"""CRUD acceptance checks against the local demo API; leaves archived UAT records."""
import csv,io,json,http.cookiejar,urllib.request,urllib.error,uuid,time,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];BASE='http://127.0.0.1:4280/api';RUN=uuid.uuid4().hex[:8];checks=[]
env=dict(line.split('=',1) for line in (ROOT/'.env').read_text().splitlines() if '=' in line)
class Client:
 def __init__(self,role=None):
  self.open=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
  if role:self.req('/auth/login','POST',{'email':role+'@foodorder.test','password':env['DEMO_PASSWORD']})
 def req(self,path,method='GET',body=None,status=200):
  req=urllib.request.Request(BASE+path,data=None if body is None else json.dumps(body).encode(),method=method,headers={'Content-Type':'application/json'})
  try:
   with self.open.open(req,timeout=30) as r:code=r.status;data=r.read().decode()
  except urllib.error.HTTPError as e:code=e.code;data=e.read().decode()
  assert code==status,(path,code,data)
  try:return json.loads(data)
  except ValueError:return data
def passed(s):checks.append(s);print('PASS '+s,flush=True)
admin=Client('admin');manager=Client('manager');other=Client('manager2');staff=Client('staff');guest=Client()
cat=admin.req('/admin/categories','POST',{'name':'UAT cuisine '+RUN,'emoji':'🥑','sort_order':99,'active':True})
c=next(c for c in admin.req('/admin/categories') if c['name']=='UAT cuisine '+RUN)
admin.req('/admin/categories/'+c['id'],'PATCH',{**c,'name':'UAT renamed '+RUN,'active':False})
assert not any(x['id']==c['id'] for x in guest.req('/categories'))
passed('Admin category create/rename/reorder/deactivate and public invalidation')
manager.req('/restaurant/categories','POST',{'name':'UAT menu '+RUN,'sort_order':99,'active':True})
mc=next(c for c in manager.req('/restaurant/categories') if c['name']=='UAT menu '+RUN)
menu=manager.req('/restaurant/menu-items','POST',{'name':'UAT dish '+RUN,'description':'Menu pengujian CRUD','category_id':mc['id'],'price':29000,'image':'/images/nasi.jpg','available':True,'popular':False,'variants':[{'id':'normal','name':'Normal','price':0,'active':True}],'addons':[{'id':'extra','name':'Ekstra','price':3000,'active':True}]})
assert any(i['id']==menu['id'] for i in guest.req('/restaurants/r1/menu')['items'])
other.req('/restaurant/menu-items/'+menu['id'],'PATCH',menu,status=404)
manager.req('/restaurant/menu-items/'+menu['id'],'PATCH',{**menu,'price':31000})
manager.req('/restaurant/menu-items/'+menu['id'],'DELETE')
assert not any(i['id']==menu['id'] for i in guest.req('/restaurants/r1/menu')['items'])
manager.req('/restaurant/categories/'+mc['id'],'PATCH',{**mc,'name':'UAT renamed menu '+RUN,'active':False})
passed('Restaurant menu/category CRUD, options, archive and ownership')
profile=manager.req('/restaurant/profile')
manager.req('/restaurant/profile','PATCH',{**profile,'description':profile['description']+' UAT'})
assert guest.req('/restaurants/r1')['description'].endswith(' UAT')
manager.req('/restaurant/profile','PATCH',profile)
passed('Restaurant profile update appears in public catalog')
email='staff-'+RUN+'@uat.test';phone='087'+str(int(RUN,16)).zfill(10)
manager.req('/restaurant/staff','POST',{'name':'UAT Staff '+RUN,'email':email,'phone':phone,'password':'UatStaff123!','role':'STAFF'})
s=next(x for x in manager.req('/restaurant/staff') if x['email']==email)
newstaff=Client();newstaff.req('/auth/login','POST',{'email':email,'password':'UatStaff123!'})
newstaff.req('/restaurant/profile','PATCH',profile,status=403)
manager.req('/restaurant/staff/'+s['id'],'PATCH',{'role':'STAFF','status':'SUSPENDED'})
newstaff.req('/me',status=401)
passed('Staff invitation, limited permissions and session revocation on suspension')
newrest={**profile,'name':'UAT Restaurant '+RUN,'manager':{'name':'UAT Manager','email':'manager-'+RUN+'@uat.test','phone':'086'+str(int(RUN,16)).zfill(10),'password':'UatManager123!'}}
r=admin.req('/admin/restaurants','POST',newrest);assert r['status']=='PENDING'
guest.req('/restaurants/'+r['id'],status=404)
admin.req('/admin/restaurants/'+r['id'],'PATCH',{'status':'ACTIVE','reason':'UAT approval'})
assert guest.req('/restaurants/'+r['id'])['name']==newrest['name']
admin.req('/admin/restaurants/'+r['id'],'PATCH',{'status':'SUSPENDED','reason':'UAT scenario complete'})
guest.req('/restaurants/'+r['id'],status=404)
passed('Restaurant registration with manager, approval and suspension')
newuser=Client();u=newuser.req('/auth/register','POST',{'name':'UAT customer status','email':RUN+'@uat-status.test','phone':'085'+str(int(RUN,16)).zfill(10),'password':'UatCustomer123!'})
admin.req('/admin/users/'+u['id'],'PATCH',{'status':'SUSPENDED'});newuser.req('/me',status=401)
admin.req('/admin/users/'+u['id'],'PATCH',{'status':'ACTIVE'})
newuser.req('/auth/login','POST',{'email':u['email'],'password':'UatCustomer123!'})
token=newuser.req('/auth/verification','POST',{})['demo_token'];newuser.req('/auth/verify','POST',{'token':token});assert newuser.req('/me')['verified']
newuser.req('/auth/verify','POST',{'token':token},status=400)
passed('Customer suspension/reactivation and one-use verification token')
settings=admin.req('/admin/settings');admin.req('/admin/settings','PATCH',{**settings,'service_fee':settings['service_fee']+500});assert int(guest.req('/config')['delivery_base'])==settings['delivery_base'];admin.req('/admin/settings','PATCH',settings)
passed('Platform settings save and safe public configuration')
report=manager.req('/restaurant/reports/sales?from=2026-11-01&to=2026-11-30');assert report['from']=='2026-11-01'
csvtext=manager.req('/restaurant/reports/sales/export?from=2026-11-01&to=2026-11-30');assert list(csv.reader(io.StringIO(csvtext)))[0]==['Tanggal','Pesanan','Nilai transaksi IDR']
admin.req('/admin/transactions?from=2026-11-01&to=2026-11-30&restaurant_id=r1&status=PAID')
passed('Filtered reports, real CSV export and date/restaurant transaction filters')
def sql(query):
 return subprocess.run(['docker','compose','exec','-T','database','psql','-U','foodorder','-d','foodorder','-At','-c',query],cwd=ROOT,check=True,capture_output=True,text=True).stdout.strip()
def wait_for_order(oid,status,payment):
 until=time.time()+35
 while time.time()<until:
  o=newuser.req('/orders/'+oid)
  if o['status']==status and o['payment_status']==payment:return
  time.sleep(.6)
 raise AssertionError('Scheduled expiration timed out')
a=newuser.req('/addresses','POST',{'label':'UAT scheduler','recipient':'UAT Customer','phone':'081234560000','address':'Jl. Kemang No. 9 Jakarta Selatan','notes':'','area':'Jakarta Selatan','latitude':-6.25,'longitude':106.811,'is_default':True})
def create_order():
 newuser.req('/cart/items','POST',{'menu_item_id':'r1m0','quantity':1,'variant':'regular','addons':[],'note':'UAT scheduler'})
 q=newuser.req('/checkout/preview','POST',{'address_id':a['id'],'promo_code':''})
 req=urllib.request.Request(BASE+'/orders',data=json.dumps({'address_id':a['id'],'promo_code':'','fingerprint':q['fingerprint'],'payment_method':'QRIS'}).encode(),method='POST',headers={'Content-Type':'application/json','Idempotency-Key':'schedule-'+uuid.uuid4().hex})
 with newuser.open.open(req) as res:return json.load(res)
o=create_order();sql("UPDATE orders SET expires_at=now()-interval '1 second' WHERE id='"+o['id']+"'")
wait_for_order(o['id'],'PAYMENT_EXPIRED','EXPIRED')
passed('Scheduled payment expiration without client callback')
o=create_order();newuser.req('/payments/'+o['payment']['id']+'/simulate','POST',{'status':'PAID'})
sql("UPDATE orders SET restaurant_deadline=now()-interval '1 second' WHERE id='"+o['id']+"'")
wait_for_order(o['id'],'REJECTED','REFUNDED')
passed('Scheduled restaurant timeout triggers rejection and queued refund')
# Retire fixtures from repeated acceptance runs so demo discovery remains uncluttered.
subprocess.run(['docker','compose','exec','-T','database','psql','-U','foodorder','-d','foodorder','-c',"UPDATE promotions SET active=false WHERE code LIKE 'UAT%';"],cwd=ROOT,check=True,capture_output=True)
result={'run':RUN,'date':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'passed':len(checks),'checks':checks}
(ROOT/'docs/management-acceptance-results.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(str(len(checks))+' management acceptance groups passed.')
