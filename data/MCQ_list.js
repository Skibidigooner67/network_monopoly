// 選擇題題庫：q=題目、options=選項、answer=正確選項的編號（從 0 開始）
const MCQ_list = [
  { q: "下列何者最能說明 Network 與 Internet 的關係？", options: ["Network 一定等於 Internet", "Internet 是由許多 Network 互相連接形成的全球性網路", "只要使用瀏覽器，就是使用 Internet 而非 Network", "沒有 Internet，區域網路一定無法存在"], answer: 1 },
  { q: "Computer Network 的五大元素中，哪一項最能說明「設備之間必須遵守共同規則才能交換資料」？", options: ["Protocol", "Service", "Address", "Medium"], answer: 0 },
  { q: "Physical Topology 與 Logical Topology 的主要差異是什麼？", options: ["Physical Topology 只適用無線網路", "Logical Topology 只適用有線網路", "Physical Topology 看「怎麼接」，Logical Topology 看「資料怎麼走」", "Physical Topology 是軟體設定，Logical Topology 是實體線路"], answer: 2 },
  { q: "在 Bus Topology 中，兩端通常需要 Terminator 的主要原因是什麼？", options: ["增加無線訊號強度", "自動分配 IP Address", "讓每台電腦都有獨立頻寬", "吸收訊號，避免 Signal Reflection 造成干擾"], answer: 3 },
  { q: "Star Topology 的主要風險是什麼？", options: ["中央節點可能成為 Single Point of Failure", "所有節點都必須排成環狀", "每個節點都要直接連到其他所有節點", "只能用同軸電纜"], answer: 0 },
  { q: "若 Full Mesh Topology 有 6 個節點，所需實體連線數為多少？", options: ["6", "10", "15", "30"], answer: 2 },
  { q: "關於 Access Point，下列敘述何者正確？", options: ["AP 一定等於 Internet", "AP 提供無線裝置進入既有網路的連接入口", "AP 只能連接伺服器，不能連接手機", "AP 的主要功能是分配 Public IP"], answer: 1 },
  { q: "Optical Network Terminal (ONT) 的主要用途最接近下列何者？", options: ["將所有封包做安全過濾", "讓交換器學習 MAC Address", "將網域名稱轉換為 IP Address", "作為光纖進入建築物後的光纖網路終端設備"], answer: 3 },
  { q: "Switch 與 Router 最基本的差異是什麼？", options: ["Switch 主要連接同一 LAN 內設備，Router 主要連接不同 Network", "Switch 一定運作於 OSI 第三層，Router 一定運作於第一層", "Switch 負責 DNS 查詢，Router 負責壓接網路線", "Router 只能用在家用網路，Switch 只能用在企業網路"], answer: 0 },
  { q: "OSI 分層設計的主要目的，下列何者最適合？", options: ["讓所有資料都只在 Physical Layer 處理", "取消各層之間的功能差異", "將複雜通訊拆成不同責任層，便於設計、標準化與維護", "讓每台電腦都必須安裝七張網卡"], answer: 2 },
  { q: "在 OSI 模型中，Frame 主要屬於哪一層的 傳輸單位 (PDU)？", options: ["Internet Access", "Data Link Layer", "Network Layer", "Application Layer"], answer: 1 },
  { q: "TCP/IP 四層架構中，OSI 的 Application、Presentation、Session 三層大致整合到哪一層？", options: ["Network Access Layer", "Internet Layer", "Transport Layer", "Application Layer"], answer: 3 },
  { q: "Ethernet 相關標準主要屬於哪一個 IEEE 標準？", options: ["IEEE 802.3", "IEEE 802.11", "IEEE 802.15", "IEEE 802.1X"], answer: 0 },
  { q: "標準 Ethernet MAC Address 長度為多少？", options: ["16 bits", "32 bits", "48 bits", "128 bits"], answer: 2 },
  { q: "Switch 建立 MAC Address Table 時，主要根據 Frame 的哪一個欄位進行 Learning？", options: ["Destination IP", "Source MAC Address", "Subnet Mask", "DNS Server"], answer: 1 },
  { q: "Ethernet Broadcast MAC Address 為何？", options: ["00:00:00:00:00:00", "127.0.0.1", "192.168.1.255", "FF:FF:FF:FF:FF:FF"], answer: 3 },
  { q: "IPv4 Address 每個 Octet 的數值範圍為何？", options: ["0～255", "1～512", "0～1024", "0～65535"], answer: 0 },
  { q: "/24 通常對應哪一個 Subnet Mask？", options: ["255.0.0.0", "255.255.0.0", "255.255.255.0", "255.255.255.255"], answer: 2 },
  { q: "ARP 的主要功能是什麼？", options: ["將 Domain Name 轉換為 IP Address", "將 IPv4 Address 對應到 MAC Address", "將 Private IP 轉換為 Public IP", "將資料切割成 Segment"], answer: 1 },
  { q: "DNS 的核心功能是什麼？", options: ["分配 IP、Mask、Gateway", "檢查 Ethernet Frame 是否錯誤", "學習 Source MAC 所在 Port", "將 Domain Name 解析為 IP Address"], answer: 3 }
];
