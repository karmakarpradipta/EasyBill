import { NextResponse } from "next/server";
import { getBillDetail } from "@/lib/bill-form-data";
import { getOrCreateBusinessProfile } from "@/lib/business-profile";
import { UUID_REGEX } from "@/lib/loadsheet-data";
import { renderBillPdfBuffer } from "@/lib/pdf/bill-pdf";
import { getSession } from "@/lib/session";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let session;
  try {
    session = await getSession();
  } catch {
    return NextResponse.json(
      { error: "Service temporarily unavailable" },
      { status: 503 },
    );
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  const [bill, businessProfile] = await Promise.all([
    getBillDetail(id),
    getOrCreateBusinessProfile(),
  ]);

  if (!bill) {
    return NextResponse.json({ error: "Bill not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const safeFilename = `${bill.billNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;

  const buffer = await renderBillPdfBuffer(bill, businessProfile);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
