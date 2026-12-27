import { prisma } from "./src/lib/prisma.js";

try {
  const result = await prisma.$queryRaw`SELECT current_database() AS name`;
  console.log("Connected database:", result[0].name);
} catch (error) {
  console.error("Database check failed:", error.message);
} finally {
  await prisma.$disconnect();
}
