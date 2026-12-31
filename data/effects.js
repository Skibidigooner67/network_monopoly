// 格子效果文本（獨立檔案，可自行修改文字與步數）
const TILE_EFFECTS = {
  1: { name: "選擇題", desc: "答對再前進 3 步，答錯不加步數",
       correctSteps: 3, wrongSteps: 0,
       correctText: "答對了！再前進 3 步", wrongText: "答錯了，沒有額外步數" },
  2: { name: "是非題", desc: "答對再前進 2 步，答錯不加步數",
       correctSteps: 2, wrongSteps: 0,
       correctText: "答對了！再前進 2 步", wrongText: "答錯了，沒有額外步數" },
  3: { name: "幸運格", desc: "隨機獲得減速卡或雙倍衝刺卡", text: "踩到幸運格，隨機獲得技能卡！",
       pool: ["slow", "double"] }          // 每張機率相同；只影響幸運格的技能卡
};
const LABELS = { start: "起點／終點", win: "最先繞完一圈回到起點，獲勝！" };   // 起點與終點是同一格

// ---- 卡牌規則 ----
// 答題成功時：以 chance 的機率獲得獎勵卡，並從 pool 裡隨機抽一張（每張機率相同）
const CARD_DROP = { chance: 0.5, pool: ["flat", "boost", "immune"] };

// targeting：choose = 由使用者選一名玩家；random = 隨機選一名玩家；self = 直接套用在抽到卡的玩家
// allowSelf：choose / random 時，true = 可以選到自己；false = 只會選到其他玩家
const CARDS = {
  slow:   { category: "技能卡", name: "減速卡", targeting: "choose", allowSelf: false,
            desc: "選擇一名玩家，其下回合移動步數 -1",
            appliedText: "玩家 {n} 下回合移動步數 -1" },
  flat:   { category: "獎勵卡", name: "爆胎卡", targeting: "random", allowSelf: false,
            desc: "隨機選擇一名玩家，其下回合跳過，無法前進",
            appliedText: "玩家 {n} 爆胎了，下回合將跳過" },
  boost:  { category: "獎勵卡", name: "加速卡", targeting: "choose", allowSelf: true,
            desc: "選擇一名玩家，其下回合的題目直接提示解答",
            appliedText: "玩家 {n} 下回合的題目會直接提示解答" },
  immune: { category: "獎勵卡", name: "免疫卡", targeting: "self", allowSelf: true,
            desc: "可以擋下一次爆胎（無法擋下減速卡）",
            appliedText: "玩家 {n} 獲得免疫，可以擋下一次爆胎" },
  double: { category: "技能卡", name: "雙倍衝刺卡", targeting: "self", allowSelf: true,
            desc: "下回合可選擇使用，轉盤與答題額外步數皆 ×2；代價是再下一個自己的回合休息",
            appliedText: "玩家 {n} 獲得雙倍衝刺卡，下回合開始時可選擇使用或放棄" }
};

// 卡牌相關的提示文字（{n}、{r}、{steps}、{category} 會被程式換成實際內容）
const CARD_TEXT = {
  get: "玩家 {n} 獲得{category}！",
  pick: "請選擇一名玩家",
  randomPick: "隨機選擇中…",
  blocked: "玩家 {n} 的免疫生效，擋下了爆胎！",
  player: "玩家 {n}",
  self: "玩家 {n}（自己）",
  noTarget: "沒有可以選擇的玩家，這張卡作廢",
  skipped: "玩家 {n} 爆胎了，本回合跳過",
  slowed: "轉到 {r}，受到減速影響，前進 {steps} 步",
  hintOn: "加速卡生效：已標示正確答案",
  doubleUsed: "雙倍衝刺已啟動！本回合轉盤與答題額外步數皆 ×2，下次自己的回合休息",
  doubleDeclined: "已放棄雙倍衝刺卡，本回合正常前進",
  doubleRest: "玩家 {n} 雙倍衝刺後休息，本回合跳過（無法用免疫卡抵銷）"
};

// 答題計時提示文字
const QUIZ_TEXT = {
  timer: "剩餘 {s} 秒",
  timeout: "時間到！判定答錯，換下一位玩家"
};
