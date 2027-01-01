import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@kinetixui/ui";

export default function Page() {
  return (
    <ResizablePanelGroup direction="horizontal" className="h-40 w-full">
      <ResizablePanel defaultSize={50}>One</ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={50}>Two</ResizablePanel>
    </ResizablePanelGroup>
  );
}
