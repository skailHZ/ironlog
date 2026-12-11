# Пайплайн 3D-анатомии (Blender 5.3, фоновый режим)

Исходник: Z-Anatomy (`assets-src/zanatomy`, не в git; CC BY-SA 4.0, основа — BodyParts3D, CC BY-SA 2.1 JP).

```
B=blender.exe; W=assets-src/work
$B -b assets-src/zanatomy/Z-Anatomy/Startup.blend --python extract.py -- $W/arm.json   # рука, пояс, туловище + упрощение
$B -b --factory-startup --python clean.py -- $W/arm.blend $W/arm_clean.blend          # чистая сцена
$B -b $W/arm_clean.blend --python rig.py -- $W/arm_rig.blend                          # кости и веса
$B -b $W/arm_rig.blend --python anim_otv.py -- $W/arm_otv.blend                       # анимация «отведение»
$B -b $W/arm_otv.blend --python gif.py -- <папка кадров> otv                          # превью с подсветкой
```
