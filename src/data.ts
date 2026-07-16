import type {City,Hotel} from './types';
const img=(id:string,w=1200)=>`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=82`;
export const cities:City[]=[
 {id:'北京',name:'北京',subtitle:'古都新韵，相逢京城',image:img('photo-1508804185872-d7badad00f7d')},
 {id:'上海',name:'上海',subtitle:'摩登都会，江畔夜色',image:img('photo-1538428494232-9c0d8a3ab403')},
 {id:'杭州',name:'杭州',subtitle:'湖光山色，诗意江南',image:img('photo-1537531383496-f4749b8032cf')},
 {id:'成都',name:'成都',subtitle:'烟火巷陌，自在慢生活',image:img('photo-1533460004989-cef01064af7e')}
];
const roomImgs=[img('photo-1611892440504-42a792e24d32'),img('photo-1590490360182-c33d57733427'),img('photo-1566665797739-1674de7a421a')];
const makeRooms=(base:number):Hotel['rooms']=>[
 {id:'r1',name:'雅致大床房',bed:'1张1.8米大床',area:32,breakfast:'双人早餐',cancel:'入住前1天免费取消',capacity:2,stock:4,price:base,image:roomImgs[0]},
 {id:'r2',name:'豪华双床房',bed:'2张1.2米单人床',area:38,breakfast:'双人早餐',cancel:'入住当日18:00前免费取消',capacity:2,stock:3,price:base+12000,image:roomImgs[1]},
 {id:'r3',name:'城市景观套房',bed:'1张2米特大床',area:58,breakfast:'行政礼遇及双早',cancel:'入住前2天免费取消',capacity:3,stock:2,price:base+39000,image:roomImgs[2]}
];
const hotel=(id:string,city:string,name:string,area:string,stars:number,rating:number,base:number,photo:string,tags:string[]):Hotel=>({id,city,name,area,address:`${area}核心地段，近地铁站`,stars,rating,reviewCount:Math.floor(rating*437),tags,facilities:['免费 Wi-Fi','健身中心','自助早餐','24小时前台','行李寄存','免费停车'],description:'以舒适空间和细致服务连接城市与旅途。酒店交通便捷，客房安静通透，是商务出行与城市度假的理想落脚点。',images:[img(photo),...roomImgs],rooms:makeRooms(base)});
export const hotels:Hotel[]=[
 hotel('bj-1','北京','北京璞庭酒店','王府井',5,4.8,72800,'photo-1564501049412-61c2a3083791',['近地铁','亲子友好']),hotel('bj-2','北京','京华逸居酒店','国贸CBD',4,4.7,56800,'photo-1551882547-ff40c63fe5fa',['商务精选','城市景观']),hotel('bj-3','北京','雁栖湖畔度假酒店','怀柔区',5,4.9,96800,'photo-1566073771259-6a8506099945',['湖景度假','免费停车']),
 hotel('sh-1','上海','外滩云际酒店','外滩',5,4.9,108800,'photo-1542314831-068cd1dbfeeb',['江景房','步行至外滩']),hotel('sh-2','上海','衡山里精品酒店','徐家汇',4,4.7,64800,'photo-1455587734955-081b22074882',['设计酒店','梧桐街区']),hotel('sh-3','上海','浦东悦庭酒店','陆家嘴',5,4.8,88800,'photo-1571896349842-33c89424de2d',['商务出行','高空景观']),
 hotel('hz-1','杭州','西湖隐庐酒店','西湖景区',5,4.9,93800,'photo-1582719478250-c89cae4dc85b',['西湖景观','中式庭院']),hotel('hz-2','杭州','运河雅舍酒店','拱墅区',4,4.6,49800,'photo-1520250497591-112f2f40a3f4',['运河夜景','文化街区']),hotel('hz-3','杭州','钱江新城观景酒店','钱江新城',5,4.8,78800,'photo-1584132967334-10e028bd69f7',['江景房','近地铁']),
 hotel('cd-1','成都','太古里漫心酒店','春熙路',5,4.8,69800,'photo-1559599238-308793637427',['市中心','美食周边']),hotel('cd-2','成都','宽窄云居酒店','宽窄巷子',4,4.7,52800,'photo-1549294413-26f195200c16',['川西院落','步行可达']),hotel('cd-3','成都','麓湖逸境酒店','天府新区',5,4.9,82800,'photo-1445019980597-93fa8acb246c',['湖畔度假','亲子友好'])
];
export const getHotel=(id?:string)=>hotels.find(h=>h.id===id);
