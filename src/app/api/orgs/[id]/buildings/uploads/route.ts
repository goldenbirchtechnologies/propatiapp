import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { cloudinary, uploadToCloudinary } from '@/lib/cloudinary';
import { getOrgPropertyAccess } from '@/lib/org-property-access';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function safeExtension(file: File) {
  const extensions: Record<string, string> = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
  return extensions[file.type] || '';
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const resourceType = formData.get('resourceType') === 'document' ? 'document' : 'image';
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'Files must be between 1 byte and 25MB.' }, { status: 400 });
    }
    if (!safeExtension(file) || (resourceType === 'image' && !file.type.startsWith('image/'))) {
      return NextResponse.json({ error: 'Choose a JPEG, PNG, WebP or PDF file.' }, { status: 400 });
    }

    if (resourceType === 'document') {
      if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
        const bytes = Buffer.from(await file.arrayBuffer());
        const result = await cloudinary.uploader.upload(`data:${file.type};base64,${bytes.toString('base64')}`, { folder: `propati/estate-manager/${id}/private-documents`, resource_type: 'raw', type: 'authenticated' });
        return NextResponse.json({ success: true, data: { url: 'private:cloudinary', publicId: result.public_id, name: file.name, mimeType: file.type, sizeBytes: file.size, storage: 'cloudinary' } });
      }
      const fileName = `${randomUUID()}${safeExtension(file)}`;
      const targetDir = path.join(tmpdir(), 'propati-private-buildings', id);
      await mkdir(targetDir, { recursive: true });
      await writeFile(path.join(targetDir, fileName), Buffer.from(await file.arrayBuffer()));
      return NextResponse.json({ success: true, data: { url: `private:local:${fileName}`, name: file.name, mimeType: file.type, sizeBytes: file.size, storage: 'local' } });
    }

    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
      const result = await uploadToCloudinary(
        file,
        `propati/estate-manager/${id}/buildings`,
        resourceType === 'image' ? 'image' : 'raw',
      );
      return NextResponse.json({
        success: true,
        data: {
          url: result.url,
          publicId: result.publicId,
          name: file.name,
          mimeType: file.type || null,
          sizeBytes: file.size,
          storage: 'cloudinary',
        },
      });
    }

    // Local storage fallback keeps development workflows functional without
    // pretending an external upload succeeded.
    const extension = safeExtension(file);
    const fileName = `${randomUUID()}${extension}`;
    const relativeDir = path.posix.join('uploads', 'estate-manager', id, 'buildings');
    const targetDir = path.join(process.cwd(), 'public', ...relativeDir.split('/'));
    await mkdir(targetDir, { recursive: true });
    await writeFile(path.join(targetDir, fileName), Buffer.from(await file.arrayBuffer()));

    return NextResponse.json({
      success: true,
      data: {
        url: `/${relativeDir}/${fileName}`,
        publicId: null,
        name: file.name,
        mimeType: file.type || null,
        sizeBytes: file.size,
        storage: 'local',
      },
    });
  } catch (error) {
    console.error('Building asset upload error:', error);
    return NextResponse.json({ error: 'Could not upload this file.' }, { status: 500 });
  }
}
