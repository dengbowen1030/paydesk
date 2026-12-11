import { ConversationPanel } from "@/components/chat/ConversationPanel";

export function EmployerChatPage() {
  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">分店业务群聊</h1>
        <p className="mt-1 text-sm text-slate-500">
          在总聊天群与各门店独立沟通，按日期查阅历史消息。
        </p>
      </div>
      <ConversationPanel />
    </div>
  );
}
