// 基本設定
const CHARACTER_IMAGES = [            // 玩家 1~5 的人物圖檔（放在 image/character 資料夾）
  "image/character/player1.png", "image/character/player2.png", "image/character/player3.png",
  "image/character/player4.png", "image/character/player5.png"
];
const MOVE_MS = 800;                  // 移動動畫：每走一格的毫秒數
// 20 格的類型（依順序，第 1 格為起點，也是終點：繞完一圈回到第 1 格就獲勝）：1=選擇題 2=是非題 3=幸運格
const BOARD_LAYOUT = [3,1,2,3,1,2,1,3,2,1,3,2,1,3,1,2,3,1,2,3];
// 卡牌動畫時間（毫秒）
const CARD_ANIM = {
  popMs: 600,     // 卡牌彈出
  holdMs: 800,    // 蓋牌 / 翻開後停留
  flipMs: 900,    // 翻牌
  flyMs: 1000,    // 飛向被選玩家
  skipMs: 1800    // 跳過回合時的提示停留
};

// 答題時間限制（秒）：時間到沒作答，自動判答錯並換人
const ANSWER_SECONDS = 30;
