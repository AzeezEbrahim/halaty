import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { IconShare, IconPlus } from "@tabler/icons-react";

export default async function SharesPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Shares</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage and track all your shared case studies
          </p>
        </div>
        <Button>
          <IconPlus className="mr-2 h-4 w-4" />
          Create New Share
        </Button>
      </div>

      {/* Empty State */}
      <Card className="mt-6">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <IconShare className="h-8 w-8 text-muted-foreground" />
          </div>
          <CardTitle>No shares yet</CardTitle>
          <CardDescription>
            Share your case studies with healthcare providers using secure
            links.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-3 pb-6">
          <Button>
            <IconPlus className="mr-2 h-4 w-4" />
            Create New Share
          </Button>
          <Button variant="outline">
            <IconPlus className="mr-2 h-4 w-4" />
            Create Case Study First
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
