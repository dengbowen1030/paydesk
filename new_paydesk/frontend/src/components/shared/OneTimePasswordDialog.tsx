import * as React from "react";
import { AlertTriangle, Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface OneTimePasswordInfo {
  name: string;
  temporaryPassword: string;
  scene: "create" | "reset";
}

export interface OneTimePasswordDialogProps {
  info: OneTimePasswordInfo | null;
  onClose: () => void;
}

export function OneTimePasswordDialog({
  info,
  onClose,
}: OneTimePasswordDialogProps) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setCopied(false);
  }, [info]);

  if (!info) return null;

  const copyText = `PayDesk 登录凭据\n登录姓名：${info.name}\n初始密码：${info.temporaryPassword}\n请登录后尽快前往「个人账号设置」修改密码。`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      toast.success("已复制姓名与初始密码到剪贴板");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("复制失败，请手动选中上方密码复制");
    }
  };

  return (
    <Dialog open={Boolean(info)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2 text-slate-900">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50 text-amber-600 border border-amber-200">
              <KeyRound className="h-4 w-4" />
            </div>
            <DialogTitle>
              {info.scene === "create"
                ? "账号已创建 · 一次性初始密码"
                : "密码已重置 · 一次性临时密码"}
            </DialogTitle>
          </div>
          <DialogDescription>
            系统不保存明文密码。请立即复制并发送给对应人员，关闭此窗口后将无法再次查看。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-slate-500">登录姓名</span>
            <span className="font-semibold text-slate-900 select-all">
              {info.name}
            </span>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <div className="mb-1.5 text-xs text-slate-500">一次性初始密码</div>
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5 font-mono text-base font-semibold tracking-wide text-slate-900 tabular-nums select-all break-all">
              {info.temporaryPassword}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {info.scene === "reset"
              ? "该账号此前的全部在线登录会话已被立即强制吊销。关闭弹窗后无法再次查看明文密码。"
              : "请通过安全渠道告知员工登录后前往「个人账号设置」修改本人密码。关闭弹窗后无法再次查看。"}
          </span>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="default"
            className="w-full sm:w-auto"
            onClick={handleCopy}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                已复制凭据
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                一键复制姓名与初始密码
              </>
            )}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            我已妥善保存，关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
