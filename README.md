# 微形 Microforma

[打开互动展厅](https://rmgx-sanae.github.io/blender-cell-biology-gallery/)　[获取 Blender Cell Biology skill](https://github.com/RMgX-sanae/blender-cell-biology)

六件 Blender Cell Biology 作品收在后墙的独立抽屉里。点选柜位，蓝色 Foundry A6 会沿导轨到位，夹住托架，转向观众侧的观看台。可以拆解两套模型、翻看两组结构图集，也可以播放两段机制短片。

[![微形互动展厅预览](docs/assets/exhibition.jpg)](https://rmgx-sanae.github.io/blender-cell-biology-gallery/)

## 本地观看

已安装 Node.js 和 pnpm 时，在本目录运行以下命令。预览服务支持影片的分段读取。

```sh
pnpm install --frozen-lockfile
pnpm preview
```

本地地址为 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)。已构建的版本可直接托管在静态 HTTP 服务上。

GitHub Pages 从本仓库 main 分支的 `docs/` 目录发布。

## 编辑

`docs/index.html`、`docs/gallery.css` 和 `docs/gallery.js` 分别包含版面、视觉与展品目录。每件展品在详情中列出建模依据。`hall.js` 管理机械臂取还和镜头，`hall-fixtures.js` 布置导轨、抽屉与观看台，`viewer.js` 是展品详情的三维查看器。修改这些源文件后运行 `pnpm build`。

血蓝蛋白沿用 6R83 的十个来源亚基，保持每个亚基内部的八个功能单元。超净工作台按七个器械部件组拆解。网页中的位移用于分辨各组。两组图集展示红藻藻胆体与衣藻轴丝。短片分别为 32 秒的 V 型质子泵循环和 Arp2/3 教学影片中 25 秒的分支成核章节。

三维视图支持鼠标拖动、触屏双指缩放和键盘方向键。加减键控制缩放，Home 复位。展厅右上角可以切换全厅视角和动效。用户开启系统减少动态效果后，选柜会直接送达。缺少 WebGL 时，六个柜位仍可打开原有的模型静帧、图集和影片。

机械臂取自原作 Foundry A6 的 Blender 装配，网页沿用关节、夹爪和补偿缸的原始几何。为适配两侧取放，底座供电改用同轴旋转接头。夹爪握持托架金属柱，四件结构作品放在缩比托架上，两部影片以双面展片陈列。查看[机械臂导出与运动检查](examples/foundry-a6/README.md)。
