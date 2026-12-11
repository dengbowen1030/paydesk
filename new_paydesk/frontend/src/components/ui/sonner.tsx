import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      theme="light"
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "bg-white border border-slate-200 text-slate-900 shadow-md rounded-lg text-sm",
          description: "text-slate-500 text-xs",
        },
      }}
      {...props}
    />
  );
}
