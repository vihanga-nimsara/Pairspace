import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.user.upsert({
    where: { email: "demo@pairspace.dev" },
    update: {},
    create: {
      id: "demo-user",
      email: "demo@pairspace.dev",
      name: "You",
    },
  });
  console.log("Seeded demo user.");
}

main().finally(() => prisma.$disconnect());
