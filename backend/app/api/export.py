"""Server-side PDF export (Phase 8.3).

The frontend renders the canvas scene to a high-resolution PNG and sends it
here. This endpoint wraps the image in a PDF sized to the content, so the
exported PDF matches what the user sees on the canvas.
"""

import base64
import io
import os
import tempfile

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from PIL import Image
from pydantic import BaseModel, Field
from reportlab.pdfgen import canvas as pdfcanvas
from sqlalchemy.orm import Session

from app.api.deps import get_optional_user, require_access, resolve_project_access
from app.core.database import get_db
from app.models.project import Project

router = APIRouter(prefix="/projects", tags=["export"])

# Maximum canvas edge for the exported PDF, in pixels. Keeps the file size
# and render time bounded while remaining crisp at screen resolution.
MAX_EXPORT_EDGE = 2400


class ExportPdfRequest(BaseModel):
    png: str = Field(..., description='PNG data URL of the rendered canvas')
    width: float = Field(..., gt=0)
    height: float = Field(..., gt=0)


def _decode_png(data_url: str) -> bytes:
    """Decode a `data:image/png;base64,…` URL to raw PNG bytes."""
    if not data_url.startswith('data:image/png;base64,'):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail='Expected a PNG data URL'
        )
    try:
        png_bytes = base64.b64decode(data_url.split(',', 1)[1])
        Image.open(io.BytesIO(png_bytes)).verify()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail='Could not decode PNG image'
        ) from None
    return png_bytes


@router.post(
    "/{project_id}/export/pdf",
    status_code=status.HTTP_200_OK,
)
def export_pdf(
    project_id: str,
    payload: ExportPdfRequest,
    user = Depends(get_optional_user),
    share_token: str | None = None,
    db: Session = Depends(get_db),
) -> Response:
    """Export a project's scene as a PDF.

    `png` is a data URL of the rendered canvas, `width`/`height` are its
    intrinsic pixel dimensions. Access follows the normal project rules:
    owner or any share-link holder may export.
    """
    access = resolve_project_access(project_id, user, share_token, db)
    require_access(access)

    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Project not found')

    png_bytes = _decode_png(payload.png)

    # Clamp the edge so enormous diagrams don't blow up memory.
    scale = min(1.0, MAX_EXPORT_EDGE / max(payload.width, payload.height, 1))
    draw_w = payload.width * scale
    draw_h = payload.height * scale

    # Page size fits the image with a small margin, in portrait or landscape
    # orientation. reportlab pagesize is (width, height) in points.
    margin = 36  # points
    page_w = draw_w + 2 * margin
    page_h = draw_h + 2 * margin
    pagesize = (page_w, page_h)

    buffer = io.BytesIO()
    pdf = pdfcanvas.Canvas(buffer, pagesize=pagesize)
    # drawImage needs a file path in this reportlab version, so write the PNG
    # to a temporary file first.
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
        tmp.write(png_bytes)
        tmp_path = tmp.name
    try:
        # Center the image on the page.
        x = (pagesize[0] - draw_w) / 2
        y = (pagesize[1] - draw_h) / 2
        pdf.drawImage(tmp_path, x, y, width=draw_w, height=draw_h)
        pdf.showPage()
        pdf.save()
    finally:
        os.unlink(tmp_path)

    pdf_bytes = buffer.getvalue()
    return Response(
        content=pdf_bytes,
        media_type='application/pdf',
        headers={
            'Content-Disposition': f'attachment; filename="{project.name}.pdf"',
            'Content-Length': str(len(pdf_bytes)),
        },
    )
