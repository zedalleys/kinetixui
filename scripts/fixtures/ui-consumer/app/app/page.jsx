"use client";

import * as React from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
} from "@kinetixui/ui";

/** A settings screen: the mix a real product page uses, with no chart, grid or drag and drop. */
export default function Page() {
  const [enabled, setEnabled] = React.useState(false);
  return (
    <main className={cn("p-6", enabled && "bg-muted")}>
      <Tabs defaultValue="team">
        <TabsList>
          <TabsTrigger value="team">Team</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
        </TabsList>
        <TabsContent value="team">
          <Card>
            <CardHeader>
              <CardTitle>
                Members <Badge>3</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Sam</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              <Dialog>
                <DialogTrigger asChild>
                  <Button>Invite</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogTitle>Invite a member</DialogTitle>
                  <DialogDescription>They get an email.</DialogDescription>
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" />
                  <Select defaultValue="viewer">
                    <SelectTrigger aria-label="Role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="viewer">Viewer</SelectItem>
                      <SelectItem value="editor">Editor</SelectItem>
                    </SelectContent>
                  </Select>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="alerts">
          <Label htmlFor="alerts">Email alerts</Label>
          <Switch id="alerts" checked={enabled} onCheckedChange={setEnabled} />
        </TabsContent>
      </Tabs>
    </main>
  );
}
