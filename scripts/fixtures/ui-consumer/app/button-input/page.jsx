import { Button, Input } from "@kinetixui/ui";

export default function Page() {
  return (
    <form>
      <Input aria-label="Email" type="email" />
      <Button type="submit">Save</Button>
    </form>
  );
}
