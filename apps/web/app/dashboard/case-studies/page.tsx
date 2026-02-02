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
import { IconPlus } from "@tabler/icons-react";

export default async function CaseStudiesPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Case Studies
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Organize and share medical records with healthcare providers
          </p>
        </div>
        <Button>
          <IconPlus className="mr-2 h-4 w-4" />
          Create Case Study
        </Button>
      </div>

      {/* Empty State */}
      <Card className="mt-6">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <IconPlus className="h-8 w-8 text-muted-foreground" />
          </div>
          <CardTitle>No case studies yet</CardTitle>
          <CardDescription>
            Create a case study to organize and share your medical records with
            healthcare providers.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center pb-6">
          <Button>
            <IconPlus className="mr-2 h-4 w-4" />
            Create Case Study
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
