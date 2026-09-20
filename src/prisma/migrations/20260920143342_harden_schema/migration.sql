-- AlterTable
ALTER TABLE "Expense" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Group" ALTER COLUMN "telegramChatId" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "telegramUserId" SET DATA TYPE TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Expense_groupId_telegramMessageId_key" ON "Expense"("groupId", "telegramMessageId");
