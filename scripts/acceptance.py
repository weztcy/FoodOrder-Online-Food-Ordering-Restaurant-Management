"""Integration acceptance suite. Requires the demo Compose stack; creates isolated UAT records.
Run: python scripts/acceptance.py [--resilience] [--base http://localhost:4280]
Resilience stops/starts ONLY this project's Redis and injects one failing outbox job.
"""
import argparse,json,urllib.request,urllib.error,http.cookiejar,uuid,time,hmac,hashlib,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
parser=argparse.ArgumentParser();parser.add_argument('--base',default='http://127.0.0.1:4280');parser.add_argument('--resilience',action='store_true');args=parser.parse_args()
ROOT=Path(__file__).resolve().parents[1];BASE=args.base+'/api';RUN=uuid.uuid4().hex[:9];results=[]
env=dict(line.split('=',1) for line in (ROOT/'.env').read_text().splitlines() if '=' in line and not line.startswith('#'))
class Client:
 def __init__(self):self.open=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 def req(self,path,method='GET',body=None,status=200,headers=None):
  req=urllib.request.Request(BASE+path,data=None if body is None else json.dumps(body).encode(),method=method,headers={'Content-Type':'application/json',**(headers or {})})
  try:
   with self.open.open(req,timeout=30) as r:code=r.status;raw=r.read().decode();data=json.loads(raw) if raw else {}
  except urllib.error.HTTPError as e:code=e.code;data=json.loads(e.read().decode())
  assert code==status,f'{method} {path}: expected {status}, got {code}: {data}'
  return data
 def login(self,role):self.req('/auth/login','POST',{'email':role+'@foodorder.test','password':env['DEMO_PASSWORD']});return self
def check(name,fn):
 fn();results.append(name);print('PASS '+name,flush=True)
def sql(query):
 r=subprocess.run(['docker','compose','exec','-T','database','psql','-U','foodorder','-d','foodorder','-v','ON_ERROR_STOP=1','-At','-c',query],cwd=ROOT,capture_output=True,text=True,check=True);return r.stdout.strip()
def wait(fn,timeout=25):
 until=time.time()+timeout
 while time.time()<until:
  if fn():return
  time.sleep(.6)
 raise AssertionError('Condition timed out')
guest=Client();customer=Client().login('customer');manager=Client().login('manager');staff=Client().login('staff');admin=Client().login('admin');other_manager=Client().login('manager2')
def new_customer(n):
 c=Client();user=c.req('/auth/register','POST',{'name':'UAT '+RUN+n,'email':RUN+n+'@uat.test','phone':'089'+str(int(uuid.uuid4().hex[:10],16))[:12],'password':'UatSecure123!'});address=c.req('/addresses','POST',{'label':'UAT rumah','recipient':'UAT User','phone':'081234560000','address':'Jl. Kemang UAT No. 15, Jakarta Selatan','notes':'Data uji otomatis','area':'Jakarta Selatan','latitude':-6.25,'longitude':106.811,'is_default':True});return c,user,address
c,u,address=new_customer('a');c2,u2,address2=new_customer('b')
item=lambda mid='r1m0':{'menu_item_id':mid,'quantity':2,'variant':'regular','addons':['egg'],'note':'Sambal terpisah'}
def add(client=c,mid='r1m0'):
 client.req('/cart/items/all','DELETE');return client.req('/cart/items','POST',item(mid))
def quote(client=c,a=address,code=''):return client.req('/checkout/preview','POST',{'address_id':a['id'],'promo_code':code})
def order(client=c,a=address,code=''):
 add(client);q=quote(client,a,code);key='uat-'+uuid.uuid4().hex;b={'address_id':a['id'],'promo_code':code,'fingerprint':q['fingerprint'],'payment_method':'QRIS'};return client.req('/orders','POST',b,headers={'Idempotency-Key':key})
def pay(o,state='PAID',client=c,event=None):return client.req('/payments/'+o['payment']['id']+'/simulate','POST',{'status':state,**({'event_id':event} if event else {})})
def role_checks():
 guest.req('/orders',status=401);c.req('/admin/users',status=403);staff.req('/restaurant/staff',status=403);staff.req('/restaurant/menu-items','POST',{},status=403);c.req('/restaurant/orders',status=403)
check('RBAC: visitor/customer/staff/manager/admin',role_checks)
def discovery():
 korean=guest.req('/restaurants?category=Korea')
 assert korean['total']>0 and all(row['category']=='Korea' for row in korean['items'])
 assert any(row['id']=='r1' for row in guest.req('/restaurants?q=Nasi%20%26%20Cerita')['items'])
 assert guest.req('/restaurants?latitude=0&longitude=0')['total']==0
 assert guest.req('/restaurants?page=1&size=3')['items'].__len__()==3
check('Discovery filters, coverage, pagination',discovery)
def cart_checks():
 cart=add();assert cart['subtotal']==76000
 c.req('/cart/items','POST',item('r2m0'),status=409)
 c.req('/cart/items','POST',{**item(),'variant':''},status=400)
 c.req('/cart/items','POST',{**item(),'addons':['invalid']},status=400)
 ci=cart['items'][0];cart=c.req('/cart/items/'+ci['id'],'PATCH',{'quantity':3,'note':'Tanpa bawang'});assert cart['subtotal']==114000
 assert c.req('/cart')['items'][0]['note']=='Tanpa bawang'
check('Cart variants/add-ons, notes, quantity and single restaurant',cart_checks)
def coverage():
 far=c.req('/addresses','POST',{**address,'id':None,'label':'Jauh','latitude':0,'longitude':0,'is_default':False});c.req('/checkout/preview','POST',{'address_id':far['id'],'promo_code':''},status=400)
check('Checkout refuses address outside service radius',coverage)
def stale_price():
 add();q=quote();menu=manager.req('/restaurant/menu-items');i=next(i for i in menu if i['id']=='r1m0');original=i.copy()
 try:
  manager.req('/restaurant/menu-items/r1m0','PATCH',{**i,'price':i['price']+1000})
  c.req('/orders','POST',{'address_id':address['id'],'promo_code':'','fingerprint':q['fingerprint'],'payment_method':'QRIS'},status=409,headers={'Idempotency-Key':'stale-'+RUN})
  assert quote()['totals']['subtotal']==78000
  manager.req('/restaurant/menu-items/r1m0/availability','PATCH',{'available':False})
  c.req('/checkout/preview','POST',{'address_id':address['id'],'promo_code':''},status=400)
  assert not next(i for i in guest.req('/restaurants/r1/menu')['items'] if i['id']=='r1m0')['available']
 finally:manager.req('/restaurant/menu-items/r1m0','PATCH',original)
check('Changed price requires consent; unavailable item rejected; cache invalidation',stale_price)
o=order();oid=o['id']
def snapshots_and_keys():
 assert c.req('/orders','POST',{},headers={'Idempotency-Key':o['idempotency_key']})['id']==oid
 c.req('/addresses/'+address['id'],'PATCH',{**address,'address':'Alamat baru setelah checkout UAT'})
 assert c.req('/orders/'+oid)['address_snapshot']['address']==address['address']
 i=next(i for i in manager.req('/restaurant/menu-items') if i['id']=='r1m0')
 try:
  manager.req('/restaurant/menu-items/r1m0','PATCH',{**i,'name':'UAT changed name'})
  assert c.req('/orders/'+oid)['items'][0]['name']==i['name']
 finally:manager.req('/restaurant/menu-items/r1m0','PATCH',i)
 c2.req('/orders/'+oid,status=404);other_manager.req('/orders/'+oid,status=404)
 assert not any(row['id']==oid for row in manager.req('/restaurant/orders')['items'])
check('Order idempotency, immutable snapshots and cross-account isolation',snapshots_and_keys)
def webhook_checks():
 guest.req('/payments/webhook/sandbox','POST',{'status':'PAID'},status=401,headers={'X-Payment-Signature':'forged'})
 paid=pay(o,event='uat-event-'+RUN);assert paid['status']=='PENDING_RESTAURANT'
 duplicate=pay(o,event='uat-event-'+RUN);assert duplicate['status']=='PENDING_RESTAURANT';assert len([h for h in duplicate['history'] if h['to_status']=='PENDING_RESTAURANT'])==1
 pay(o,event='uat-second-event-'+RUN)
 assert any(row['id']==oid for row in manager.req('/restaurant/orders')['items'])
 assert sql("SELECT count(*) FROM payments WHERE order_id='"+oid+"'")=='1'
check('Forged webhook rejected; verified repeated webhook is idempotent',webhook_checks)
def lifecycle():
 other_manager.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':'CONFIRMED','reason':''},status=404)
 manager.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':'COMPLETED','reason':''},status=400)
 for status in ['CONFIRMED','PREPARING','READY_FOR_PICKUP','ON_DELIVERY']:manager.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':status,'reason':''})
 staff.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':'COMPLETED','reason':''},status=403)
 c.req('/orders/'+oid+'/cancel','POST',{'reason':'Terlambat batal'},status=400)
 manager.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':'COMPLETED','reason':''})
 assert c.req('/orders?scope=active')['total']==0
 assert any(row['id']==oid for row in c.req('/orders?scope=history')['items'])
 c.req('/orders/'+oid+'/review','POST',{'rating':5,'comment':'UAT pesanan berjalan sampai selesai'})
 c.req('/orders/'+oid+'/review','POST',{'rating':4,'comment':'Duplikat harus ditolak'},status=409)
 manager.req('/restaurant/orders/'+oid+'/status','PATCH',{'status':'PREPARING','reason':''},status=400)
check('Complete fulfillment state machine, operational delivery authorization and one review',lifecycle)
def failures():
 for state in ['FAILED','EXPIRED']:
  failed=pay(order(),state);assert failed['status']=='PAYMENT_EXPIRED' and failed['payment_status']==state
  assert not any(row['id']==failed['id'] for row in manager.req('/restaurant/orders')['items'])
check('Failed/expired payments never reach restaurant active list',failures)
def refunds():
 rejected=pay(order());manager.req('/restaurant/orders/'+rejected['id']+'/status','PATCH',{'status':'REJECTED','reason':''},status=400)
 manager.req('/restaurant/orders/'+rejected['id']+'/status','PATCH',{'status':'REJECTED','reason':'Dapur penuh untuk pengujian'})
 wait(lambda:c.req('/orders/'+rejected['id'])['payment_status']=='REFUNDED')
 cancelled=pay(order());c.req('/orders/'+cancelled['id']+'/cancel','POST',{'reason':'Uji pembatalan pelanggan'});wait(lambda:c.req('/orders/'+cancelled['id'])['payment_status']=='REFUNDED')
 admin.req('/admin/orders/'+oid+'/refund','POST',{'amount':1000,'reason':'Uji refund sebagian'})
 wait(lambda:c.req('/orders/'+oid)['payment_status']=='PARTIALLY_REFUNDED')
check('Rejection and cancellation trigger refunds; administrative partial refund',refunds)
def promo_concurrency():
 promo=admin.req('/admin/promotions','POST',{'code':'UAT'+RUN.upper(),'type':'FIXED','value':5000,'max_discount':5000,'minimum':1000,'quota':1,'per_user_limit':1,'restaurant_id':'r1','customer_id':'','starts_at':'2026-01-01T00:00:00Z','ends_at':'2030-01-01T00:00:00Z','active':True})
 add(c);add(c2);q1=quote(c,address,'UAT'+RUN.upper());q2=quote(c2,address2,'UAT'+RUN.upper())
 def create(t):
  cli,a,q=t
  try:return cli.req('/orders','POST',{'address_id':a['id'],'promo_code':'UAT'+RUN.upper(),'fingerprint':q['fingerprint'],'payment_method':'QRIS'},headers={'Idempotency-Key':'quota-'+uuid.uuid4().hex})
  except AssertionError as e:
   assert 'got 400' in str(e) or 'got 409' in str(e);return None
 with ThreadPoolExecutor(max_workers=2) as ex:out=list(ex.map(create,[(c,address,q1),(c2,address2,q2)]))
 assert len([x for x in out if x])==1
 assert sql("SELECT used FROM promotions WHERE code='UAT"+RUN.upper()+"'")=='1'
 for i,x in enumerate(out):
  if x:(c if i==0 else c2).req('/orders/'+x['id']+'/cancel','POST',{'reason':'Selesai uji kuota'})
check('Concurrent promotion quota cannot be exceeded',promo_concurrency)
def auth_recovery():
 reset=c.req('/auth/forgot-password','POST',{'email':u['email']});token=reset['demo_token'];c.req('/auth/reset-password','POST',{'token':token,'password':'NewUatPassword123!'})
 c.req('/auth/reset-password','POST',{'token':token,'password':'Again123!'},status=400)
 c.req('/me',status=401);c.req('/auth/login','POST',{'email':u['email'],'password':'NewUatPassword123!'})
check('Password reset token expires/one-time and revokes old sessions',auth_recovery)
def notifications():
 wait(lambda:any(n['order_id']==oid for n in c.req('/notifications')))
 notes=c.req('/notifications');n=next(n for n in notes if n['order_id']==oid)
 c.req('/notifications/'+n['id']+'/read','PATCH',{});assert next(x for x in c.req('/notifications') if x['id']==n['id'])['read_at']
check('Queued in-app notifications and read state',notifications)
def reports_admin():
 assert manager.req('/restaurant/reports/sales')['summary']['orders']>0
 assert all(o['payment_status'] in ['PAID','REFUNDED','PARTIALLY_REFUNDED'] for o in manager.req('/restaurant/dashboard')['orders'])
 assert admin.req('/admin/dashboard')['platform']['customers']>=31
 assert admin.req('/admin/transactions?status=PAID')['total']>0
 assert admin.req('/admin/audit-logs?q=ORDER_STATUS')['total']>0
 assert admin.req('/admin/health')['database']=='UP'
check('Restaurant/admin reporting, transaction search, audit and health',reports_admin)
if args.resilience:
 def redis_outage():
  subprocess.run(['docker','compose','stop','redis'],cwd=ROOT,check=True,capture_output=True)
  try:
   assert guest.req('/restaurants')['total']>0
   before=int(sql('SELECT count(*) FROM orders'));o2=order();assert int(sql('SELECT count(*) FROM orders'))==before+1
   wait(lambda:any(n['order_id']==o2['id'] for n in c.req('/notifications')))
   assert admin.req('/admin/health')['redis']=='DEGRADED'
   c.req('/orders/'+o2['id']+'/cancel','POST',{'reason':'Uji Redis selesai'})
  finally:subprocess.run(['docker','compose','start','redis'],cwd=ROOT,check=True,capture_output=True)
  wait(lambda:admin.req('/admin/health')['redis']=='UP')
 check('Redis outage: DB checkout and PostgreSQL worker fallback preserve transactions',redis_outage)
 def dead_letter():
  jid='uat-dead-'+RUN;sql("INSERT INTO background_jobs(id,job_type,payload,dedupe_key,attempts) VALUES('"+jid+"','UAT_UNKNOWN','{}','"+jid+"',4)")
  wait(lambda:sql("SELECT status FROM background_jobs WHERE id='"+jid+"'")=='DEAD')
  admin.req('/admin/jobs/'+jid+'/retry','POST',{})
  assert sql("SELECT attempts FROM background_jobs WHERE id='"+jid+"'") in ('0','1')
  sql("UPDATE background_jobs SET status='COMPLETED',last_error='UAT fixture resolved' WHERE id='"+jid+"'")
 check('Worker retries, dead-letter state and manual retry',dead_letter)
report={'run':RUN,'date':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'base':args.base,'resilience':args.resilience,'passed':len(results),'checks':results}
(ROOT/'docs'/'acceptance-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(f'\n{len(results)} acceptance groups passed. Report: docs/acceptance-results.json')
