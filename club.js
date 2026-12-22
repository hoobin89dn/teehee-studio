// Rank uses lifetime points, independent of voucher exchanges.
function tier(points){
 if(points>=300)return ['Kim cương',0]
 return points>=100?['Vàng',300-points]:['Bạc',100-points]
}
function membership(m){
 const [auto,left]=tier(m.earned)
 const rank=m.tier_override||auto
 const progress=m.earned>=300?100:m.earned>=100?(m.earned-100)/2:m.earned
 return `<div class="club-card"><small>TEEHEE CLUB　/　${rank}</small>
 <strong>${m.balance} điểm</strong>
 <span>${m.visits} lần ghé · Đã tích ${m.earned} điểm</span>
 ${m.tier_override?'<span>Hạng do TeeHee xét duyệt</span>':`<progress max="100" value="${progress}" aria-label="Tiến độ nâng hạng"></progress>
 <span>${left?'Còn '+left+' điểm lên hạng '+(m.earned<100?'Vàng':'Kim cương'):'Đã đạt hạng cao nhất'}</span>`}</div>`
}
function offerText(r){
 const price=n=>(n*1000).toLocaleString('vi-VN')+' ₫'
 const value=r.kind==='percent'?r.value+'%':price(r.value)
 return 'Giảm '+value+(r.minimum?' · Đơn từ '+price(r.minimum):' · Mọi đơn')+(r.expires?' · Đến '+r.expires.split('-').reverse().join('/'):'')
}
