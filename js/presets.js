/* 下拉式選單的預設選項。可依需求自行增修。 */
(function () {
  var SDG_ZH = [
    '消除貧窮', '消除飢餓', '健康與福祉', '優質教育', '性別平等', '淨水及衛生',
    '可負擔的潔淨能源', '良好工作與經濟成長', '產業創新與基礎建設', '減少不平等',
    '永續城市與社區', '責任消費與生產', '氣候行動', '海洋生態', '陸地生態',
    '和平正義與有力的制度', '夥伴關係'
  ];
  var SDG_EN = [
    'No Poverty', 'Zero Hunger', 'Good Health and Well-being', 'Quality Education',
    'Gender Equality', 'Clean Water and Sanitation', 'Affordable and Clean Energy',
    'Decent Work and Economic Growth', 'Industry, Innovation and Infrastructure',
    'Reduced Inequalities', 'Sustainable Cities and Communities',
    'Responsible Consumption and Production', 'Climate Action', 'Life Below Water',
    'Life on Land', 'Peace, Justice and Strong Institutions', 'Partnerships for the Goals'
  ];

  var STYLE_SAMPLE = '台灣校園經濟學系列，扁平向量插畫，米白紙紋底、深藍輪廓、芥末黃與湖水綠色塊、珊瑚紅強調重點';
  var CHAR_SAMPLE = '主角固定為黑短髮、圓眼鏡、白色制服、黃色斜背包的高中生';
  var RULES_SAMPLE = '以全形豎線為分組提示，分開排版。所有中文用繁體，保留安全邊界，勿添加其他文字、商標或浮水印';

  window.PRESETS = {
    sdg: function (lang) {
      return SDG_ZH.map(function (n, i) {
        return lang === 'en' ? 'SDG ' + (i + 1) + ' ' + SDG_EN[i] : 'SDG ' + (i + 1) + ' ' + n;
      });
    },
    sdgUrl: function (n) { return 'https://sdgs.un.org/goals/goal' + n; },
    /* 聯合國 SDGs 官方色 */
    sdgColor: function (n) {
      return ['#E5243B', '#DDA63A', '#4C9F38', '#C5192D', '#FF3A21', '#26BDE2', '#FCC30B', '#A21942', '#FD6925',
        '#DD1367', '#FD9D24', '#BF8B2E', '#3F7E44', '#0A97D9', '#56C02B', '#00689D', '#19486A'][n - 1] || '#888';
    },

    教材: [
      '知識圖卡_SDGs主題.pdf，第 1 頁',
      '課本第 _ 章「＿＿」',
      '自編講義：＿＿',
      '新聞報導：＿＿（媒體名稱，年/月/日）'
    ],
    總秒數: ['120', '180', '240', '300', '360', '480', '600'],
    說明: [
      '每張預計講述20秒，含停頓。',
      '所有價格、匯率及時薪均為教學假設。',
      '圖卡中的地區與人物皆為虛構。',
      '數據來源請見參考資料，引用時請標註年份。',
      '本腳本供生成式 AI 繪製 12 張知識圖卡使用。'
    ],
    參考資料: [
      'https://sdgs.un.org/goals',
      'https://www.un.org/sustainabledevelopment/',
      'https://github.com/TheEconomist/big-mac-data',
      'https://data.worldbank.org/'
    ],
    面向: ['信念', '認知', '行動', '情意', '技能', '態度', '引言', '探究', '反思', '結論'],
    秒數: ['10', '15', '20', '25', '30', '40', '45', '60'],
    標題: ['＿＿是什麼？', '為什麼要關心＿＿？', '數字會說話', '換個角度看', '我們可以怎麼做？', '一起行動吧'],
    內容片語: [
      '從生活情境切入，',
      '以具體數字說明：',
      '對比兩種觀點：',
      '提醒：此為假設情境，',
      '延伸思考：',
      '行動建議：'
    ],
    逐字稿片語: [
      '你有沒有想過，',
      '先記住你的答案，等一下我們一起算。',
      '假設',
      '換個角度想想，',
      '所以，',
      '這就是我們能先做的一步。'
    ],

    /* 繪圖提示詞建構器 */
    b_spec: [
      '繪製一張16:9橫式知識圖卡，1920×1080',
      '繪製一張9:16直式知識圖卡，1080×1920',
      '繪製一張1:1方形知識圖卡，1080×1080',
      '繪製一張4:3橫式知識圖卡，1600×1200',
      '繪製一張3:4直式知識圖卡，1200×1600',
      '繪製一張A4直式知識圖卡，2480×3508'
    ],
    b_style: [
      STYLE_SAMPLE,
      '扁平向量插畫，奶油白底、深藍輪廓、暖橘與天空藍色塊',
      '日系水彩手繪風，柔和粉彩色調、大量留白',
      '等距 3D 插畫，明亮飽和色、柔和陰影',
      '復古網點印刷風，限定三色、紙張顆粒質感',
      '黑板粉筆手繪風，深綠底、白黃粉筆字',
      '剪紙拼貼風，色紙層次、手作陰影'
    ],
    b_character: [
      CHAR_SAMPLE,
      '主角固定為綁馬尾、穿運動服外套的高中女生',
      '主角固定為戴棒球帽、背帆布包的國中男生',
      '主角固定為一隻戴圓眼鏡的橘色小狐狸',
      '不設定固定主角，以物件與圖示為主'
    ],
    b_titleLine: [
      '左上以深藍粗黑體排標題「{標題}」，右上角小字「{頁碼}」',
      '頂部置中以粗黑體排標題「{標題}」，右下角小字「{頁碼}」',
      '左側直排粗黑體標題「{標題}」，右上角小字「{頁碼}」'
    ],
    b_scene: [
      '主角站在畫面中央，指向右側的資訊圖表',
      '主角與同學圍著桌子討論，桌上攤開資料',
      '左右對照構圖，中間以箭頭連接',
      '主角手持放大鏡觀察關鍵物件'
    ],
    b_note: ['假設情境', '示意圖', '虛構案例', '資料來源：＿＿'],
    b_rules: [
      RULES_SAMPLE,
      '所有中文用繁體，保留安全邊界，勿添加其他文字、商標或浮水印',
      '文字精簡、字級清楚，所有中文用繁體，勿添加浮水印'
    ]
  };
})();
