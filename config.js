/* ==========================================================================
   圣诞贺卡自定义配置（直接修改这里并上传到 GitHub 仓库即可生效）
   ========================================================================== */

window.NOEL_CONFIG = {
  // 0. 开屏诗句（点击任意位置后星尘散开，进入圣诞树并淡入音乐）
  splash: [
    "如果幸福真的来临，",
    "请不要急着追问它会停留多久。",
  ],
  splashHint: "请点击任意位置",

  // 1. 英文主标题（同时也会显示在左侧 noel.js 第 13 行）
  title: "Merry Christmas",

  // 2. 收件人称呼
  to: "To：褚佳莱",

  // 3. 你的专属圣诞祝福（数组里每一项是一行文字，可自由增减）
  poem: [
    "圣诞快乐！",
    "希望你能吃好睡好，",
    "每天都能开心。",
    "天冷了多穿点别冻着了。",
  ],

  // 4. 背景圣诞音乐（已内置原创编配《平安夜》冬日八音盒+钢琴立体声配乐；
  //    你也可以把自己的 .mp3 放到 ./audio/ 目录并改这里的文件名）
  music: "./audio/christmas-eve.mp3",

  // 5. 你的专属 15 张照片墙（可随时修改每张照片的 title / sub 配文）
  photos: [
    { src: "./photos/01.jpg", title: "No.01", sub: "WINTER MEMORY · 01" },
    { src: "./photos/02.jpg", title: "No.02", sub: "WINTER MEMORY · 02" },
    { src: "./photos/03.jpg", title: "No.03", sub: "WINTER MEMORY · 03" },
    { src: "./photos/04.jpg", title: "No.04", sub: "WINTER MEMORY · 04" },
    { src: "./photos/05.jpg", title: "No.05", sub: "WINTER MEMORY · 05" },
    { src: "./photos/06.jpg", title: "No.06", sub: "WINTER MEMORY · 06" },
    { src: "./photos/07.jpg", title: "No.07", sub: "WINTER MEMORY · 07" },
    { src: "./photos/08.jpg", title: "No.08", sub: "WINTER MEMORY · 08" },
    { src: "./photos/09.jpg", title: "No.09", sub: "WINTER MEMORY · 09" },
    { src: "./photos/10.jpg", title: "No.10", sub: "WINTER MEMORY · 10" },
    { src: "./photos/11.jpg", title: "No.11", sub: "WINTER MEMORY · 11" },
    { src: "./photos/12.jpg", title: "No.12", sub: "WINTER MEMORY · 12" },
    { src: "./photos/13.jpg", title: "No.13", sub: "WINTER MEMORY · 13" },
    { src: "./photos/14.jpg", title: "No.14", sub: "WINTER MEMORY · 14" },
    { src: "./photos/15.jpg", title: "No.15", sub: "WINTER MEMORY · 15" },
  ],
};
