/* 3.0: brushes. One row per text: [key, English, Thai] */
(() => {
  const en = {}, th = {}, add = (p, rows) => rows.trim().split('\n').forEach(r => { const [k, a, b] = r.split('|').map(s => s.trim()); en[p + k] = a; th[p + k] = b || a; });
  add('', `
tool.brush|Brush|พู่กัน
tool.erase|Eraser|ยางลบ
tool.smudge|Smudge|เกลี่ยสี
insp.brush|Brush|พู่กัน
nav.brushes|Brushes|พู่กัน
nav.studio|Settings|ปรับพู่กัน
sec.paint|Painting|ระบายสี
sec.erased|Erased parts|ส่วนที่ลบไว้
keys.brushes|Brush, eraser, smudge|พู่กัน ยางลบ เกลี่ยสี
keys.brushSize|Brush size|ขนาดพู่กัน`);
  add('br.', `
title|Brushes|พู่กัน
bar|Brush controls|แถบพู่กัน
search|Search brushes|ค้นหาพู่กัน
new|New brush|สร้างพู่กัน
newName|New brush|พู่กันใหม่
import|Import brushes|นำเข้าพู่กัน
importD|Choose a brush file, or paste its text here.|เลือกไฟล์พู่กัน หรือวางข้อความในไฟล์ตรงนี้
importGo|Import|นำเข้า
file|Choose file|เลือกไฟล์
exportMine|Export my brushes|ส่งออกพู่กันของฉัน
export|Export|ส่งออก
changed|Settings changed|มีการปรับค่า
vec|Vector|เวกเตอร์
px|Pixels|พิกเซล
vecD|makes editable paths|ได้เส้นที่แก้ต่อได้
pxD|paints on a paint layer|วาดลงเลเยอร์สี
emptyMine|No brushes of your own yet. Open any brush, change it and choose “Save as mine”.|ยังไม่มีพู่กันของตัวเอง เปิดพู่กันสักอัน ปรับค่า แล้วกด “เก็บเป็นของฉัน”
emptyFav|Tap the star on a brush to keep it here.|กดดาวที่พู่กันเพื่อเก็บไว้ตรงนี้
emptyRecent|Brushes you use show up here.|พู่กันที่ใช้แล้วจะมาอยู่ตรงนี้
edit|Brush settings|ปรับพู่กัน
dup|Duplicate|ทำสำเนา
reset|Reset|คืนค่าเดิม
rename|Rename|เปลี่ยนชื่อ
delete|Delete brush|ลบพู่กัน
deleted|Deleted {n}|ลบ {n} แล้ว
copyOf|{n} copy|{n} สำเนา
saved|Saved {n}|เก็บ {n} แล้ว
save|Save|บันทึก
saveAs|Save as mine|เก็บเป็นของฉัน
imported|Imported {n} brushes|นำเข้าพู่กัน {n} อันแล้ว
badFile|This is not a brush file|ไฟล์นี้ไม่ใช่ไฟล์พู่กัน
newer|This brush file was made by a newer version|ไฟล์พู่กันนี้มาจากเวอร์ชันที่ใหม่กว่า
tooBig|This picture is too large|รูปนี้ใหญ่เกินไป
badImg|This picture could not be read|อ่านรูปนี้ไม่ได้
addImg|Use a picture (PNG, JPG, SVG)|ใช้รูป (PNG, JPG, SVG)
fromSel|Use the selected shapes|ใช้ชิ้นที่เลือกอยู่
pickFirst|Select a shape on the artboard first|เลือกชิ้นบนกระดานก่อน
custom|My picture|รูปของฉัน
more|More|เพิ่มเติม
try|Try the brush here|ลองพู่กันตรงนี้
tryD|Draw here to try it|ลองวาดตรงนี้ได้เลย
wave|Show the sample stroke|แสดงเส้นตัวอย่าง
curve|Pressure curve|กราฟแรงกด
curveD|Left to right: light to firm press. Drag the two dots.|ซ้ายไปขวาคือกดเบาไปกดแรง ลากจุดสองจุดเพื่อปรับ
dynNote|Pressure, tilt and barrel roll need a pen that sends them; “·” marks what this device has not sent yet. Speed and random always work.|แรงกด การเอียง และการหมุนด้าม ต้องใช้ปากกาที่ส่งค่านั้นมา เครื่องหมาย “·” คือเครื่องนี้ยังไม่เคยส่งค่ามา ส่วนความเร็วกับสุ่มใช้ได้เสมอ
pathNote|StreamLine pulls the line behind your hand. Stabilisation averages shaky movement. Motion filter removes jitter only.|ลากตามมือ ทำให้เส้นนุ่มโดยตามหลังมือ กันสั่น เฉลี่ยการสั่น กรองสัญญาณ ตัดแค่ความหยาบเล็ก ๆ
taper|Taper|ปลายเรียว
edges|Edges and paint|ขอบและสี
mixD|Pull drags colour already on the layer along with the stroke. Dilution thins the paint, and the charge runs out over distance.|ดึงสี คือลากสีที่อยู่บนเลเยอร์ไปกับเส้น เจือจางทำให้สีบางลง และสีบนพู่กันจะหมดไปตามระยะทาง
perDab|Along the stroke|ระหว่างเส้น
perStroke|Each stroke|แต่ละเส้น
tools|Drawing tools|เครื่องมือวาด
color|Brush colour|สีพู่กัน
studio|Brush Studio|สตูดิโอพู่กัน
c.fav|Favourites|รายการโปรด
c.recent|Recent|ล่าสุด
c.sketch|Sketching|ร่างภาพ
c.ink|Inking|ตัดเส้น
c.paint|Painting|ระบายสี
c.texture|Texture|พื้นผิว
c.air|Airbrush|แอร์บรัช
c.fx|Special Effects|เอฟเฟกต์
c.erase|Erasers|ยางลบ
c.smudge|Smudge|เกลี่ยสี
c.mine|Custom|ของฉัน`);
  add('fs.', `
t|Brush shape|รูปหัวพู่กัน
round|Round|กลม
oval|Oval|รี
square|Square|เหลี่ยม
flat|Flat|หัวแบน
ellipse|Elliptical|รีแบน`);
  add('fm.', `
t|Painting mode|โหมดวาด
fill|Fill colour|สีเติม
rot|Tip rotation|การหมุนหัวพู่กัน
normal|Paint Normal|วาดปกติ
fills|Paint Fills|วาดเฉพาะสีพื้น
behind|Paint Behind|วาดด้านหลัง
selection|Paint Selection|วาดในที่เลือก
inside|Paint Inside|วาดข้างใน
pick|Select a shape first, then paint in it|เลือกชิ้นก่อน แล้วค่อยวาดในชิ้นนั้น
miss|Nothing was painted: the stroke is outside the allowed area|ไม่ได้วาดอะไร เพราะเส้นอยู่นอกพื้นที่ที่โหมดนี้ให้วาด
fail|This shape is too complex for this mode. Try Paint Normal.|รูปนี้ซับซ้อนเกินไปสำหรับโหมดนี้ ลองวาดปกติ
noPen|No pen pressure seen on this device yet. Finger and mouse paint at the set size.|ยังไม่เจอแรงกดปากกาในเครื่องนี้ นิ้วกับเมาส์จะวาดตามขนาดที่ตั้ง
noTilt|No pen tilt seen on this device yet, so the set angle is used.|ยังไม่เจอการเอียงปากกาในเครื่องนี้ เลยใช้มุมที่ตั้งไว้
inkNote|The stroke is made again from your original movement, so nothing is lost.|เส้นถูกสร้างใหม่จากการลากมือเดิมของเรา รายละเอียดไม่หาย`);
  add('fd.', `
normal|Paints on top of everything.|วาดทับทุกอย่าง
fills|Paints over fills and empty space. Lines stay visible.|วาดทับสีพื้นและที่ว่าง แต่เส้นยังอยู่ครบ
behind|Paints under everything the stroke touches.|วาดใต้ทุกอย่างที่เส้นผ่าน
selection|Paints only where the selected shapes show.|วาดเฉพาะบนชิ้นที่เลือกไว้
inside|Paints only inside the fill you start in. Start on empty space to paint only empty space.|วาดเฉพาะในสีพื้นที่เริ่มลาก ถ้าเริ่มตรงที่ว่าง จะลงแค่ที่ว่าง`);
  add('bs.', `
flp|Pressure|แรงกด
flm|More options|ตัวเลือกเพิ่มเติม
modes|Painting mode|โหมดวาด
tip|Tip and shape|หัวพู่กัน
hair|Bristles|ขนแปรง
smudge|Smudge|เกลี่ยสี
path|Stroke path|แนวเส้น
grain|Grain|ลายผิว
dyn|Dynamics|การตอบสนอง
press|Pressure|แรงกด
rend|Rendering|การลงสี
mix|Wet mix|ผสมสีเปียก
color|Colour variation|สีเปลี่ยนไปเรื่อย ๆ
input|Hand, pen and layer|มือ ปากกา และเลเยอร์`);
  add('bf.', `
fFlat|Flatness|ความแบน
fSm|Smoothing|ความเนียนหลังวาด
fPr|Use pressure|ใช้แรงกด
fMin|Minimum width|กว้างน้อยสุด
fMax|Maximum width|กว้างมากสุด
fSen|Sensitivity|ความไว
fThr|Ignore pressure below|เริ่มนับแรงกดที่
fTilt|Tilt turns the tip|เอียงปากกาเพื่อหมุนหัว
fTiltS|Tilt sensitivity|ความไวการเอียง
zs|Brush size grows with zoom|ขนาดพู่กันโตตามการซูม
mrg|Merge drawing|รวมเส้นสีเดียวกัน
size|Size|ขนาด
hard|Hardness|ความแข็งขอบ
sup|Edge smoothness|ความเนียนขอบ
asp|Roundness|ความกลม
nib|Nib thickness|ความหนาหัวตัด
ang|Angle|มุม
sp|Spacing|ระยะห่าง
spJ|Spacing jitter|สุ่มระยะห่าง
count|Dabs per step|จำนวนต่อจุด
part|Particle size|ขนาดละออง
scat|Scatter|กระจาย
rotJ|Rotation jitter|สุ่มมุม
sizeJ|Size jitter|สุ่มขนาด
opJ|Opacity jitter|สุ่มความทึบ
rough|Rough edge|ขอบขรุขระ
rotBy|Direction|ทิศหัวพู่กัน
tipCol|Keep the picture’s own colours|ใช้สีของรูปเอง
stream|StreamLine|ลากตามมือ
stab|Stabilisation|กันสั่น
smooth|Motion filter|กรองสัญญาณ
corner|Keep corners|รักษามุมแหลม
pSm|Pressure smoothing|กรองแรงกด
simp|Fewer points|ลดจำนวนจุด
catchUp|Finish at the pen|ปลายเส้นจบตรงปากกา
simP|Speed as pressure|ใช้ความเร็วแทนแรงกด
tIn|Start length|ความยาวหัวเส้น
tOut|End length|ความยาวปลายเส้น
tMin|Tip width|ความกว้างปลาย
tOp|Fade at the ends|จางที่ปลาย
gMode|Grain follows|ลายติดกับ
gMove|Movement|การเคลื่อนตาม
gScale|Scale|ขนาดลาย
gDepth|Depth|ความลึก
gCon|Contrast|คอนทราสต์
gBri|Brightness|ความสว่าง
gBlend|Grain blend|วิธีผสมลาย
gRot|Rotation|หมุนลาย
gOffX|Offset X|เลื่อน X
gOffY|Offset Y|เลื่อน Y
gJit|Offset jitter|สุ่มตำแหน่ง
gVar|Depth jitter|สุ่มความลึก
op|Opacity|ความทึบ
flow|Flow|การไหลของสี
build|Build up inside a stroke|ทับซ้ำแล้วเข้มขึ้น
blend|Blend mode|โหมดผสมสี
wet|Wet edge|ขอบเปียก
rim|Edge tone|ขอบเข้ม/อ่อน
cut|Hard cut|ตัดขอบคม
air|Keep spraying while held|พ่นต่อเมื่อค้างไว้
cap|Line ends|ปลายเส้น
cH|Hue|เฉดสี
cS|Saturation|ความสด
cL|Lightness|ความสว่าง
sH|Hue|เฉดสี
sS|Saturation|ความสด
sL|Lightness|ความสว่าง
mPull|Colour pull|ดึงสี
mDil|Dilution|เจือจาง
mLoad|Charge runs out|สีหมดตามระยะ
bN|Hairs|จำนวนขน
bW|Hair width|ความหนาขน
bSplit|Split|ขนแตก
bVar|Colour per hair|สีต่างกันต่อขน
bDry|Dryness|ความแห้ง
sStr|Strength|แรงเกลี่ย
sMix|Add brush colour|ผสมสีพู่กัน
pMin|Lightest press|กดเบาสุดเหลือ`);
  add('bd.', `
fPr|A firmer press makes the shape wider.|กดแรงขึ้น เส้นกว้างขึ้น
fTilt|The tip turns towards the way the pen leans.|หัวพู่กันหมุนตามทิศที่ปากกาเอียง
zs|Off: the size stays the same on screen at any zoom.|ปิดไว้: ขนาดบนจอเท่าเดิมไม่ว่าจะซูมเท่าไร
mrg|Strokes of one colour that touch become one shape, as on a Flash layer.|เส้นสีเดียวกันที่แตะกันจะกลายเป็นรูปเดียว เหมือนวาดใน Flash
catchUp|Off: the line stops where it is when you lift.|ปิดไว้: เส้นจะหยุดตรงที่ลากถึงตอนยกมือ
simP|For fingers and mouse: slow is thick, fast is thin.|สำหรับนิ้วและเมาส์: ช้าเส้นหนา เร็วเส้นบาง
build|Off: one stroke never gets darker than its opacity.|ปิดไว้: เส้นเดียวจะไม่เข้มเกินความทึบที่ตั้ง
gMode.paper|The grain stays still like real paper, wherever you draw.|ลายอยู่นิ่งเหมือนกระดาษจริง ไม่ว่าจะวาดตรงไหน
gMode.brush|The grain travels with the brush and streaks along the stroke.|ลายเคลื่อนไปกับพู่กัน เกิดเป็นริ้วตามเส้น`);
  add('bv.', `
cap.round|Round|มน
cap.flat|Flat|ตัดตรง
rotBy.fixed|Fixed|คงที่
rotBy.dir|Stroke|ตามเส้น
rotBy.tilt|Tilt|ตามเอียง
rotBy.twist|Roll|ตามหมุน
rotBy.random|Random|สุ่ม
gMode.paper|Paper|กระดาษ
gMode.brush|Brush|พู่กัน
gBlend.height|Height|ความสูง
gBlend.multiply|Multiply|คูณ
gBlend.subtract|Subtract|ลบ`);
  add('bt.', `
none|No grain|ไม่มีลาย
paper|Paper|กระดาษ
grit|Grit|เม็ดทราย
canvas|Linen|ผ้าใบ
chalk|Chalk|ชอล์ก
streak|Streaks|ริ้ว
clouds|Clouds|เมฆ
speckle|Speckles|จุดประ
fiber|Fibres|เส้นใย
round|Round|กลม
square|Square|เหลี่ยม
charcoal|Charcoal|ถ่าน
chalkbar|Chalk bar|แท่งชอล์ก
sponge|Sponge|ฟองน้ำ
bristle|Bristles|ขนแปรง
puff|Puff|ปุย
splat|Splat|หยดสาด
dots|Dots|จุด
ring|Ring|วงแหวน
star|Star|ดาว
heart|Heart|หัวใจ
sparkle|Sparkle|ประกาย
flower|Flower|ดอกไม้
leaf|Leaf|ใบไม้
drop|Drop|หยดน้ำ`);
  add('bg.', `
size|Size|ขนาด
op|Opacity|ความทึบ
flow|Flow|การไหล
sp|Spacing|ระยะห่าง
scat|Scatter|กระจาย
rot|Rotation|มุม
grain|Grain|ลาย
col|Colour|สี`);
  add('bsr.', `
p|Pressure|แรงกด
v|Speed|ความเร็ว
t|Tilt|การเอียง
w|Barrel roll|หมุนด้าม
r|Random|สุ่ม`);
  add('bc.', `
even|Even|สม่ำเสมอ
soft|Soft|มือเบา
firm|Firm|มือหนัก
s|S-curve|ตัว S`);
  add('bm.', `
normal|Normal|ปกติ
multiply|Multiply|คูณ
screen|Screen|สกรีน
overlay|Overlay|ซ้อน
darken|Darken|มืดลง
lighten|Lighten|สว่างขึ้น
soft|Soft light|แสงนุ่ม
hard|Hard light|แสงแข็ง
dodge|Dodge|เร่งสว่าง
burn|Burn|เร่งมืด
add|Add|บวกแสง
diff|Difference|ผลต่าง
behind|Behind|ใต้สีเดิม`);
  add('bi.', `
finger|Finger|นิ้ว
f.auto|Auto|อัตโนมัติ
f.draw|Draws|วาด
f.pan|Moves view|เลื่อนจอ
fd.auto|A finger draws until a pen is used; after that it moves the view. Two fingers always zoom.|นิ้ววาดได้จนกว่าจะใช้ปากกา หลังจากนั้นนิ้วจะเลื่อนจอ สองนิ้วซูมได้เสมอ
fd.draw|A finger always draws. Two fingers zoom and move.|นิ้ววาดเสมอ สองนิ้วซูมและเลื่อน
fd.pan|A finger only moves the view, so only pen and mouse draw.|นิ้วใช้เลื่อนจออย่างเดียว วาดด้วยปากกาหรือเมาส์เท่านั้น
res|New paint layers (pixels)|เลเยอร์สีใหม่ (พิกเซล)
resD|Larger is sharper when zoomed in, and uses more memory. Layers you already have keep their size.|ยิ่งมากยิ่งคมตอนซูม แต่ใช้หน่วยความจำมากขึ้น เลเยอร์เดิมไม่เปลี่ยน
predict|Predict the next moment|เดาเส้นล่วงหน้า
predictD|Draws slightly ahead of the pen to hide delay. Guesses are never kept.|วาดนำปากกานิดหนึ่งเพื่อลดความหน่วง ส่วนที่เดาไม่ถูกบันทึก
pen|Pen|ปากกา
pressure|Pressure|แรงกด
tilt|Tilt|การเอียง
twist|Barrel roll|หมุนด้าม
merged|Full-rate movement|จับการลากถี่เต็มอัตรา
predicted|Prediction|การเดาเส้น
speed|Drawing time per frame|เวลาวาดต่อเฟรม
ms|{a} ms, worst {m}|{a} ms มากสุด {m}
yes|Detected|เจอแล้ว
notYet|Not seen yet|ยังไม่เจอ
sup|Available|ใช้ได้
noSup|Not in this browser|เบราว์เซอร์นี้ไม่มี`);
  add('pt.', `
layer|Paint {n}|เลเยอร์สี {n}
type|Paint layer|เลเยอร์สี
sub|Paint layer · {w} × {h} pixels|เลเยอร์สี · {w} × {h} พิกเซล
newLayer|New paint layer|เลเยอร์สีใหม่
newPath|New path|เส้นใหม่
vectors|Vector shapes|ชิ้นเวกเตอร์
target|Draws on: {n}|วาดลงที่: {n}
paint|Paint here|วาดบนเลเยอร์นี้
clear|Clear layer|ล้างเลเยอร์
note|Pixels, not paths: it scales up less sharply than vector shapes, and goes into SVG files as a picture.|เป็นพิกเซล ไม่ใช่เส้น: ขยายมาก ๆ จะคมน้อยกว่าเวกเตอร์ และอยู่ในไฟล์ SVG เป็นรูปภาพ
unerase|Bring back erased parts|คืนส่วนที่ลบ
uneraseD|The shape underneath is still whole. Erasing only hides.|รูปทรงข้างใต้ยังครบ การลบแค่ซ่อนไว้
nothing|Nothing to erase or smudge here|ตรงนี้ไม่มีอะไรให้ลบหรือเกลี่ย
hidden|This layer is hidden. Show it to paint on it.|เลเยอร์นี้ถูกซ่อนอยู่ เปิดก่อนถึงจะวาดได้
locked|This layer is locked|เลเยอร์นี้ล็อกอยู่
loading|The layer is still loading|เลเยอร์กำลังโหลด
hardOnly|On vector shapes the eraser always has a clean edge. Soft and textured edges work on paint layers.|บนชิ้นเวกเตอร์ ยางลบจะได้ขอบคมเสมอ ขอบนุ่มและมีลายใช้ได้บนเลเยอร์สี
noStore|This browser does not keep paint layers after closing. Save a project file (JSON) to keep them.|เบราว์เซอร์นี้ไม่เก็บเลเยอร์สีหลังปิด บันทึกเป็นไฟล์โปรเจกต์ (JSON) ไว้นะ
lost|A paint layer could not be found on this device and is now empty|หาเลเยอร์สีบางชั้นในเครื่องนี้ไม่เจอ ตอนนี้เลยว่างเปล่า
mixMerge|Paint and vector layers cannot be merged into one. Group them instead.|รวมเลเยอร์สีกับเวกเตอร์เป็นชิ้นเดียวไม่ได้ ใช้จัดกลุ่มแทน
noPath|Paint layers have no paths to combine|เลเยอร์สีไม่มีเส้นให้รวมรูปทรง
noClip|The top item cuts the others, so it has to be a vector shape|ชิ้นบนสุดเป็นตัวตัด จึงต้องเป็นเวกเตอร์
vecOnly|Vector only|เฉพาะเวกเตอร์
vecOnlyD|Leaves out {n} paint layer(s), because brush pixels cannot become clean paths.|ไม่ใส่เลเยอร์สี {n} ชั้น เพราะพิกเซลแปลงเป็นเส้นคม ๆ ไม่ได้
noteVec|vector only, {n} paint layer(s) left out|เฉพาะเวกเตอร์ ไม่รวมเลเยอร์สี {n} ชั้น
noteMix|{n} paint layer(s) inside as pictures|มีเลเยอร์สี {n} ชั้นอยู่ข้างในเป็นรูปภาพ`);
  I18N.add('en', en); I18N.add('th', th);
})();
