import { NextResponse } from "next/server";
import { getLoadsheetData } from "@/lib/loadsheet-data";
import { renderLoadsheetPdfBuffer } from "@/lib/pdf/loadsheet-pdf";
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
  const idsParam = url.searchParams.get("ids");
  const data = await getLoadsheetData({
    billIds: idsParam,
    dates: url.searchParams.get("dates"),
    date: url.searchParams.get("date"),
    marketId: url.searchParams.get("market"),
  });

  const download = url.searchParams.get("download") === "1";
  const safeFilename =
    data.selectedBillIds.length > 0
      ? `loadsheet-${data.activeBillsCount}-bills.pdf`
      : data.selectedDates.length === 1
        ? `loadsheet-${data.selectedDates[0]}.pdf`
        : data.selectedDates.length > 1
          ? `loadsheet-${data.selectedDates[0]}-to-${data.selectedDates[data.selectedDates.length - 1]}.pdf`
          : "loadsheet.pdf";

  const buffer = await renderLoadsheetPdfBuffer(data);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
