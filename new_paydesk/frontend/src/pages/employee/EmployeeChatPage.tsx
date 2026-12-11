import { ConversationPanel } from "@/components/chat/ConversationPanel";

export function EmployeeChatPage() {
  return (
    <div className="pd-chat-page min-w-0 space-y-[18px]">
      <h1 className="pd-page-title flex min-h-[42px] items-center">分店群聊</h1>
      <ConversationPanel />
    </div>
  );
}
