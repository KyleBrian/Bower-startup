import Link from "next/link"
import { ArrowUpRight } from "lucide-react"

/**
 * The announcement bar.
 *
 * A thin clay band above the navigation, carrying the thing that
 * actually shipped this month. It is one of the few clay moments on the
 * page, so it stays short and factual.
 */
export function AnnouncementBar() {
  return (
    <div className="m-banner relative z-50">
      <div className="mx-auto flex max-w-[1600px] items-center justify-center gap-x-2 px-4 py-2 text-center sm:px-8 lg:px-12">
        <p className="truncate m-caption font-semibold">
          New: M-Pesa STK prompts
          <span className="hidden sm:inline">
            {" "}— your tenants pay from their phone, with nothing to install
          </span>
        </p>
        <Link
          href="/features/paybill-integration"
          className="inline-flex shrink-0 items-center gap-1 m-caption font-bold hover:underline"
        >
          Read <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </div>
  )
}
