import { Button, Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@kinetixui/ui";

export default function Page() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button>Open</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetTitle>Filters</SheetTitle>
        <SheetDescription>Narrow the list.</SheetDescription>
      </SheetContent>
    </Sheet>
  );
}
