// Rank uses lifetime points, independent of voucher exchanges.
function tier(points){
 if(points>=300)return ['Kim cương',0]
 return points>=100?['Vàng',300-points]:['Bạc',100-points]
}
function membership(m){
 const [rank,left]=tier(m.earned)
 const progress=m.earned>=300?100:m.earned>=100?(m.earned-100)/2:m.earned
 return `<div class="club-card"><small>TEEHEE CLUB　/　${rank}</small>
 <strong>${m.balance} điểm</strong>
 <span>${m.visits} lần ghé · Đã tích ${m.earned} điểm</span>
 <progress max="100" value="${progress}" aria-label="Tiến độ nâng hạng"></progress>
 <span>${left?'Còn '+left+' điểm lên hạng '+(m.earned<100?'Vàng':'Kim cương'):'Đã đạt hạng cao nhất'}</span></div>`
}
