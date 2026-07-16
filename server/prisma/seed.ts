import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { cities, hotels } from '../../src/data';

dotenv.config();

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? 'file:./dev.db' });
const prisma = new PrismaClient({ adapter });

const toJsonText = (value: unknown) => JSON.stringify(value);
const pad = (n: number) => String(n).padStart(2, '0');
const dateStr = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (days: number) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return dateStr(date);
};

async function main() {
  for (const city of cities) {
    await prisma.city.upsert({
      where: { id: city.id },
      update: {
        name: city.name,
        subtitle: city.subtitle,
        image: city.image,
      },
      create: city,
    });
  }

  for (const hotel of hotels) {
    await prisma.hotel.upsert({
      where: { id: hotel.id },
      update: {
        cityId: hotel.city,
        name: hotel.name,
        area: hotel.area,
        address: hotel.address,
        stars: hotel.stars,
        rating: hotel.rating,
        reviewCount: hotel.reviewCount,
        tags: toJsonText(hotel.tags),
        facilities: toJsonText(hotel.facilities),
        description: hotel.description,
        images: toJsonText(hotel.images),
        isActive: true,
      },
      create: {
        id: hotel.id,
        cityId: hotel.city,
        name: hotel.name,
        area: hotel.area,
        address: hotel.address,
        stars: hotel.stars,
        rating: hotel.rating,
        reviewCount: hotel.reviewCount,
        tags: toJsonText(hotel.tags),
        facilities: toJsonText(hotel.facilities),
        description: hotel.description,
        images: toJsonText(hotel.images),
      },
    });

    for (const room of hotel.rooms) {
      const roomId = `${hotel.id}-${room.id}`;
      await prisma.roomType.upsert({
        where: { id: roomId },
        update: {
          hotelId: hotel.id,
          name: room.name,
          bed: room.bed,
          area: room.area,
          breakfast: room.breakfast,
          cancelRule: room.cancel,
          capacity: room.capacity,
          baseStock: room.stock,
          price: room.price,
          image: room.image,
          isActive: true,
        },
        create: {
          id: roomId,
          hotelId: hotel.id,
          name: room.name,
          bed: room.bed,
          area: room.area,
          breakfast: room.breakfast,
          cancelRule: room.cancel,
          capacity: room.capacity,
          baseStock: room.stock,
          price: room.price,
          image: room.image,
        },
      });

      for (let i = 0; i < 90; i += 1) {
        const date = addDays(i);
        await prisma.inventory.upsert({
          where: { roomId_date: { roomId, date } },
          update: {
            stock: room.stock,
            price: room.price,
          },
          create: {
            roomId,
            date,
            stock: room.stock,
            price: room.price,
          },
        });
      }
    }
  }

  const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'ChangeMe123!';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: '系统管理员',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      hotelId: null,
    },
    create: {
      email: adminEmail,
      name: '系统管理员',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
