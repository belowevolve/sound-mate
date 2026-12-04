import { createFileRoute } from "@tanstack/react-router"
import { Button } from "@/shared/ui/button"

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
        </div>
      </div>
    </div>
  )
}
