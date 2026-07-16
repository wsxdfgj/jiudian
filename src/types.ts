export type City={id:string;name:string;subtitle:string;image:string};
export type RoomType={id:string;name:string;bed:string;area:number;breakfast:string;cancel:string;capacity:number;stock:number;price:number;image:string};
export type Hotel={id:string;city:string;name:string;area:string;address:string;stars:number;rating:number;reviewCount:number;tags:string[];facilities:string[];description:string;images:string[];rooms:RoomType[]};
export type SearchCriteria={city:string;checkIn:string;checkOut:string;guests:number;rooms:number};
export type GuestInfo={contactName:string;phone:string;guestNames:string[];note:string};
export type PaymentMethod='wechat'|'alipay'|'card';
export type Booking={id:string;hotelId:string;roomId:string;criteria:SearchCriteria;guest:GuestInfo;payment:PaymentMethod;status:'待支付'|'预订成功'|'已取消';roomTotal:number;serviceFee:number;total:number;createdAt:string};
export type Draft={hotelId:string;roomId:string;criteria:SearchCriteria;guest?:GuestInfo};
