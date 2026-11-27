-- Refine untouched demo descriptions; customer order snapshots remain immutable.
UPDATE menu_items m SET description=v.description
FROM (VALUES
 ('r6m0','Espresso, susu segar dan gula aren lokal.'),
 ('r6m1','Croissant berlapis dengan mentega premium.'),
 ('r6m2','Espresso dengan susu hangat dan foam lembut.'),
 ('r6m3','Pastry renyah berisi cokelat pekat.'),
 ('r6m4','Roti sourdough panggang dengan butter dan selai.'),
 ('r9m0','Cheesecake lembut dengan stroberi segar.'),
 ('r9m1','Kue cokelat lembap dengan ganache pekat.'),
 ('r9m2','Lapisan mascarpone, ladyfinger dan kopi.'),
 ('r9m3','Sponge matcha dengan krim ringan.'),
 ('r9m4','Brownie cokelat dengan permukaan renyah.'),
 ('r7m0','Gulungan nori, nasi sushi dan salmon segar.'),
 ('r7m1','Ayam teriyaki dengan nasi dan sayuran.'),
 ('r7m2','Daging sapi panggang dengan saus yakiniku.'),
 ('r7m3','Udon kuah hangat dengan tempura renyah.'),
 ('r7m4','Gulungan tuna dengan mayo pedas.'),
 ('r11m0','Gulungan nori, nasi sushi dan salmon segar.'),
 ('r11m1','Ayam teriyaki dengan nasi dan sayuran.'),
 ('r11m2','Daging sapi panggang dengan saus yakiniku.'),
 ('r11m3','Udon kuah hangat dengan tempura renyah.'),
 ('r11m4','Gulungan tuna dengan mayo pedas.')
) AS v(id,description)
WHERE m.id=v.id AND m.description IN (
 'Ayam panggang, nasi hangat, sambal matah dan telur.',
 'Nasi goreng dengan telur, ayam suwir dan kerupuk.',
 'Daging sapi empuk dengan bumbu rempah pilihan.',
 'Kuah gurih kunyit dengan ayam dan soun.',
 'Sayuran segar, tahu dan saus kacang.'
);
UPDATE menu_items SET addons='[{"id":"espresso","name":"Extra espresso","price":6000,"active":true},{"id":"oat","name":"Susu oat","price":7000,"active":true}]'
WHERE id IN ('r6m0','r6m1','r6m2','r6m3','r6m4','r6m5','r6m6','r6m7') AND addons->0->>'id'='egg';
UPDATE menu_items SET addons='[{"id":"vanilla","name":"Es krim vanilla","price":10000,"active":true},{"id":"berry","name":"Saus berry","price":7000,"active":true}]'
WHERE id IN ('r9m0','r9m1','r9m2','r9m3','r9m4','r9m5','r9m6','r9m7') AND addons->0->>'id'='egg';
