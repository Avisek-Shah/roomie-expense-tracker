export function isRoomChat(chatId: number | undefined, roomChatId: string | undefined): boolean {
  return chatId !== undefined && Boolean(roomChatId) && String(chatId) === roomChatId;
}
