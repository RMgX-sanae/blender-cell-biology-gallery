# Foundry A6 结构展厅

网页从原作 `Foundry_A6.blend` 的整机装配场景导出机械臂。三种橙色外壳改用蓝色烤漆，线束、金属件、夹持齿面使用原来的功能配色。肩部补偿缸和活塞杆继续分别跟踪两端铰点。前臂滚转轴在本次取放中保持锁定。

后墙抽屉与观看台位于导轨两侧。滑台在取件侧运输托架，抵达中央后，原有 A1 回转轴带动上部装配转向观看台。底板固定在滑台。此展厅版本用同轴旋转供电接头和两段各自固定的电缆替换跨越 A1 的原基座引线。抓取架、抽屉及其三节滑轨是展厅专用部件。

各工位的夹持中心取自网格上两块相对的钢制齿面。托架接触底面后才松爪，归还时反向使用同一段动作。角度、夹持柱半径和动作帧记录在 `calibration.json`。原作比例为每个 Blender 单位 420 毫米。

## 从原始装配构建

需要原始 Blender 工程、Blender 5.3、含 NumPy 的 Python 和 gltfpack 0.25。在本仓库根目录运行。生成过程只读取原始工程。

```sh
blender -b /path/to/Foundry_A6.blend --python-exit-code 2 \
  -P examples/foundry-a6/export_arm.py -- /tmp/foundry-a6
python3 examples/foundry-a6/prepare_glb.py /tmp/foundry-a6/arm-raw.glb /tmp/foundry-a6/arm.glb
gltfpack -i /tmp/foundry-a6/arm.glb -o docs/assets/hall/foundry-a6.glb \
  -cc -si 0.075 -se 0.014 -sp -kn -af 24 -ar 16
cp /tmp/foundry-a6/arm.json examples/foundry-a6/calibration.json
pnpm build
```

`prepare_glb.py` 在各自的关节坐标系中按材料合并刚性网格，保留软管蒙皮、局部法线和指垫标记。

## 检查网站使用的模型

安装仓库依赖后运行 `node examples/foundry-a6/check-motion.mjs`。它直接读取压缩后的 GLB，检查两个停靠位、原地闭爪、垂直进出、回转中夹距和托架水平、动作段衔接，以及相对抽屉和后墙的净空。这些检查针对展厅演示轨迹。
