-- DropIndex
DROP INDEX "Expense_groupId_telegramMessageId_key";

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "itemIndex" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Expense_groupId_telegramMessageId_itemIndex_key" ON "Expense"("groupId", "telegramMessageId", "itemIndex");
