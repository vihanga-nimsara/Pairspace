import { toast } from "sonner";
import { Avatar, Icon } from "@pairspace/ui";

export type ChatToastInput = {
  name: string;
  text: string;
  avatarUrl?: string | null;
  onOpen?: () => void;
};

/** The in-app right-bottom chat alert, separate from the OS notification. */
export function showChatToast({ name, text, avatarUrl, onOpen }: ChatToastInput) {
  toast.custom(
    (id) => (
      <button
        type="button"
        className="chat-toast"
        onClick={() => {
          toast.dismiss(id);
          onOpen?.();
        }}
      >
        <Avatar name={name} src={avatarUrl} size="sm" />
        <span className="chat-toast__body">
          <span className="chat-toast__name">{name}</span>
          <span className="chat-toast__text">{text}</span>
        </span>
        <span className="chat-toast__icon" aria-hidden="true">
          <Icon name="message" size={14} />
        </span>
      </button>
    ),
    { duration: 7000 },
  );
}
