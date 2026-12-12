import { NextResponse } from "next/server";
import { getBillsDetailByIds } from "@/lib/bill-form-data";
import { getOrCreateBusinessProfile } from "@/lib/business-profile";
import { parseBillIds } from "@/lib/loadsheet-data";
import { renderBillsBatchPdfBuffer } from "@/lib/pdf/bill-pdf";
import { getSession } from "@/lib/session";

export async function GET(request: Request) {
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

  const url = new URL(request.url);
  const requestedIds = parseBillIds(url.searchParams.get("ids"));
  if (requestedIds.length === 0) {
    return NextResponse.json({ error: "No valid bill IDs" }, { status: 400 });
  }

  const [billDetails, businessProfile] = await Promise.all([
    getBillsDetailByIds(requestedIds),
    getOrCreateBusinessProfile(),
  ]);

  if (billDetails.length === 0) {
    return NextResponse.json({ error: "Bills not found" }, { status: 404 });
  }

  const download = url.searchParams.get("download") === "1";
  const safeFilename =
    billDetails.length === 1
      ? `${billDetails[0].billNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
      : `bills-batch-${billDetails.length}.pdf`;

  const buffer = await renderBillsBatchPdfBuffer(billDetails, businessProfile);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
