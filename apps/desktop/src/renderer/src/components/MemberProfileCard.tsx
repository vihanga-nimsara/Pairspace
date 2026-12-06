import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
} from "@pairspace/ui";
import type { Member } from "../lib/hub";

export type MemberProfileCardProps = {
  member: Member;
  isSelf: boolean;
  onClose: () => void;
  onMessage: () => void;
  onEdit: () => void;
};

/** ReUI-style connect card: who this is, what they do, and one action. */
export function MemberProfileCard({
  member,
  isSelf,
  onClose,
  onMessage,
  onEdit,
}: MemberProfileCardProps) {
  const handle = member.handle?.trim() || member.id.slice(0, 8);
  return (
    <Dialog open onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        title={member.name}
        description={`@${handle}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Close</Button>
            </DialogClose>
            {isSelf ? (
              <Button size="sm" leading={<Icon name="settings" size={13} />} onClick={onEdit}>
                Edit profile
              </Button>
            ) : (
              <Button size="sm" leading={<Icon name="message" size={13} />} onClick={onMessage}>
                Message
              </Button>
            )}
          </>
        }
      >
        <div className="member-card">
          <div
            className="member-card__identity"
            style={{
              background: `linear-gradient(135deg, ${member.hue}, color-mix(in srgb, ${member.hue} 42%, #000))`,
            }}
          >
            <Avatar name={member.name} src={member.avatarUrl} size="lg" />
            <div className="member-card__badges">
              <Badge tone={member.online ? "success-light" : "neutral"}>
                {member.online ? "Online" : "Away"}
              </Badge>
              <Badge tone="neutral">{member.role}</Badge>
            </div>
          </div>

          <div className="member-card__about">
            <span className="field__label">About</span>
            <p>
              {member.bio?.trim() ||
                "No bio yet. They can add one in Settings → Profile."}
            </p>
          </div>

          <div className="member-card__facts">
            <div>
              <span className="field__label">Role in project</span>
              <span>{member.role}</span>
            </div>
            <div>
              <span className="field__label">PairSpace ID</span>
              <span>@{handle}</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default MemberProfileCard;
