import { NextResponse } from "next/server";
import { authenticateShareDicomweb } from "../auth";

/**
 * OHIF Viewer configuration for shared DICOMweb access.
 * Returns a JSON config that points OHIF to the share-specific DICOMweb endpoints.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const auth = await authenticateShareDicomweb(token, request);
  if (auth instanceof NextResponse) return auth;

  const config = {
    routerBasename: "/ohif",
    showStudyList: false,
    defaultDataSourceName: "shared",
    dataSources: [
      {
        namespace: "@ohif/extension-default.dataSourcesModule.dicomweb",
        sourceName: "shared",
        configuration: {
          friendlyName: "Shared",
          name: "shared",
          wadoUriRoot: `/api/share/${token}/dicomweb/wado`,
          qidoRoot: `/api/share/${token}/dicomweb`,
          wadoRoot: `/api/share/${token}/dicomweb`,
          qidoSupportsIncludeField: false,
          supportsReject: false,
          imageRendering: "wadouri",
          thumbnailRendering: "wadouri",
          enableStudyLazyLoad: true,
          supportsFuzzyMatching: false,
          supportsWildcard: false,
        },
      },
    ],
  };

  return NextResponse.json(config, {
    headers: { "Cache-Control": "private, max-age=300" },
  });
}
