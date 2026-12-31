// 是非題題庫：q=題目、answer=true（是／O）或 false（非／X）
const TOF_list = [
  { q: "Network 一定等於 Internet，沒有 Internet 時區域網路也無法獨立運作。", answer: false },
  { q: "在 Computer Network 的五大元素中，Protocol 規範了設備之間交換資料時必須共同遵守的規則。", answer: true },
  { q: "Physical Topology 關注的是實體線路「怎麼接」，而 Logical Topology 關注的是資料在網路中「怎麼走」。", answer: true },
  { q: "在 Bus Topology 中，纜線兩端必須加裝 Terminator，主要目的是吸收訊號以避免 Signal Reflection（訊號反射）造成干擾。", answer: true },
  { q: "Star Topology 的主要風險在於中央節點若發生故障，會導致整個網路癱瘓（即 Single Point of Failure）。", answer: true },
  { q: "若一個 Full Mesh Topology 共有 6 個節點，總共需要 30 條實體連線。", answer: false },
  { q: "Access Point (AP) 的主要功能是提供無線裝置連入既有有線網路的入口。", answer: true },
  { q: "Optical Network Terminal (ONT) 是光纖網路進入建築物後的光纖網路終端設備，負責光電訊號轉換。", answer: true },
  { q: "Switch 主要用來連接不同的 Network，而 Router 主要用來連接同一個 LAN 內部的設備。", answer: false },
  { q: "OSI 分層設計的主要目的，是將複雜的網路通訊拆解為不同責任層，以利於設計、標準化與維護。", answer: true },
  { q: "在 OSI 模型中，Frame 主要屬於 Network Layer 的傳輸單位（PDU）。", answer: false },
  { q: "在 TCP/IP 四層架構中，OSI 模型的 Application、Presentation 與 Session 三層功能大致被整合進 Application Layer。", answer: true },
  { q: "有線乙太網路（Ethernet）的相關標準主要屬於 IEEE 802.3。", answer: true },
  { q: "標準 Ethernet MAC Address 的長度為 32 bits。", answer: false },
  { q: "Switch 在建立 MAC Address Table 時，主要是讀取 Frame 中的 Destination MAC Address 來進行學習（Learning）。", answer: false },
  { q: "Ethernet 的廣播位址（Broadcast MAC Address）為 FF:FF:FF:FF:FF:FF。", answer: true },
  { q: "IPv4 Address 共有 4 個 Octet，每個 Octet 的十進位數值範圍為 0～255。", answer: true },
  { q: "CIDR 表示法中的 /24 通常對應的子網路遮罩（Subnet Mask）為 255.255.0.0。", answer: false },
  { q: "ARP（位址解析協定）的主要功能是將已知的 IPv4 Address 對應查詢出實體的 MAC Address。", answer: true },
  { q: "DNS 的核心功能是自動分配 IP 位址、子網路遮罩與預設閘道給連網設備。", answer: false }
];
