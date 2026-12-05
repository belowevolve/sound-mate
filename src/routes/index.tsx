import { createFileRoute } from "@tanstack/react-router"
import { Button } from "@/shared/ui/button"
import {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/ui/dialog"

export const Route = createFileRoute("/")({ component: Home })

function Home() {
  return (
    <div className="flex min-h-svh p-6">
      <div className="flex max-w-md min-w-0 flex-col gap-4 text-sm leading-loose">
        <div>
          <h1 className="font-medium">Project ready!</h1>
          <p>You may now add components and start building.</p>
          <p>We've already added the button component for you.</p>
          <Button>Button</Button>
          <Dialog presentation="auto">
            <DialogTrigger>Open</DialogTrigger>
            <DialogContent>
              <DialogTitle>Project details</DialogTitle>
              <DialogDescription>Review the details before continuing.</DialogDescription>
              <DialogClose>Close</DialogClose>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  )
}
