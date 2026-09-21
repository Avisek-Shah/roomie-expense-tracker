-- CreateTable
CREATE TABLE "Swap" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "swappedAt" TIMESTAMP(3) NOT NULL,
    "telegramMessageId" BIGINT,

    CONSTRAINT "Swap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Swap_groupId_telegramMessageId_key" ON "Swap"("groupId", "telegramMessageId");

-- AddForeignKey
ALTER TABLE "Swap" ADD CONSTRAINT "Swap_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Swap" ADD CONSTRAINT "Swap_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
