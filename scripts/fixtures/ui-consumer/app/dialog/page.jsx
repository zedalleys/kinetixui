import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@kinetixui/ui";

export default function Page() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Open</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Edit profile</DialogTitle>
        <DialogDescription>Change your details.</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
