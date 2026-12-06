import { Toaster as SonnerToaster } from "sonner";

export type ToasterProps = {
  theme: "light" | "dark" | "system";
};

/** ReUI-style toasts, themed with the PairSpace tokens. */
export function Toaster({ theme }: ToasterProps) {
  return (
    <SonnerToaster
      theme={theme}
      position="bottom-right"
      gap={8}
      offset={16}
      visibleToasts={3}
      toastOptions={{
        classNames: {
          toast: "ps-toast",
          title: "ps-toast__title",
          description: "ps-toast__desc",
          actionButton: "btn btn--sm btn--primary",
          cancelButton: "btn btn--sm btn--secondary",
          closeButton: "ps-toast__close",
        },
      }}
    />
  );
}
