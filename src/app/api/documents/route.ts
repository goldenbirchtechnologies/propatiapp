import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { uploadDocument, uploadToCloudinary } from '@/lib/cloudinary';
import { computeDocumentVersionChainHash, sha256Hex } from '@/lib/legal-hash';

/**
 * GET /api/documents
 * List all documents for the authenticated user
 * Tenant responses expose a short-lived download route instead of a storage URL.
 */
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const documents = await prisma.document.findMany({
      where: { uploadedById: user.id },
      select: {
        id: true,
        type: true,
        version: true,
        name: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      success: true,
      documents: documents.map(({ url, ...document }) => ({
        ...document,
        url: user.role === 'tenant' ? null : url,
        downloadUrl: `/api/documents/${document.id}`,
        secureAccess: url.startsWith('private:cloudinary:'),
        sizeBytes: document.sizeBytes === null ? null : Number(document.sizeBytes),
      })),
    });
  } catch (error) {
    console.error('Get documents error:', error);
    return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 });
  }
}

/**
 * POST /api/documents
 * Upload a new document. Version is auto-incremented based on existing documents of the same type for this user.
 * Body: multipart/form-data with 'file' and 'type'
 */
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const type = formData.get('type') as string | null;

    if (!file || !type) {
      return NextResponse.json(
        { error: 'File and document type are required' },
        { status: 400 }
      );
    }

    const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    const isWordAgreement = user.role === 'landlord' && type === 'agreement' &&
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
      file.name.toLowerCase().endsWith('.docx');
    const maxBytes = 10 * 1024 * 1024;
    if (!isWordAgreement && !allowedMimeTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Only PDF, JPG, PNG and WebP documents are supported' },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json(
        { error: 'Documents must be between 1 byte and 10 MB' },
        { status: 400 }
      );
    }

    const validTypes = ['agreement', 'receipt', 'verification', 'other'];
    if (!validTypes.includes(type)) {
      return NextResponse.json(
        { error: 'Invalid document type' },
        { status: 400 }
      );
    }

    // Determine next version
    const maxVersion = await prisma.document.findFirst({
      where: { uploadedById: user.id, type },
      select: { version: true },
      orderBy: { version: 'desc' },
    });

    const nextVersion = maxVersion ? maxVersion.version + 1 : 1;
    const fileBytes = Buffer.from(await file.arrayBuffer());
    const createdAt = new Date();
    const contentHash = sha256Hex(fileBytes);
    const chainHash = computeDocumentVersionChainHash(null, contentHash, createdAt);

    // Tenant documents use authenticated Cloudinary delivery. The private reference
    // is stored in the database; the browser only receives an authorized download route.
    const folder = `propati/documents/${user.id}/${type}`;
    const isTenantDocument = user.role === 'tenant';
    let url: string;
    let secureAccess = false;

    if (isTenantDocument) {
      if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
        return NextResponse.json({ error: 'Secure document storage is not configured yet' }, { status: 503 });
      }

      const dataURI = `data:${file.type};base64,${fileBytes.toString('base64')}`;
      const uploaded = await uploadDocument(dataURI, { folder, type: 'authenticated' });
      const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      url = `private:cloudinary:${uploaded.public_id}:${extension}`;
      secureAccess = true;
    } else {
      const resourceType = isWordAgreement || file.type === 'application/pdf' ? 'raw' : 'image';
      const uploaded = await uploadToCloudinary(file, folder, resourceType);
      url = uploaded.url;
    }

    const document = await prisma.document.create({
      data: {
        listingId: null,
        uploadedById: user.id,
        type,
        version: nextVersion,
        url,
        name: file.name,
        mimeType: file.type,
        sizeBytes: BigInt(file.size),
        accessControl: 'private',
        currentVersion: 1,
        chainHash,
        createdAt,
        versions: {
          create: {
            version: 1,
            url,
            sizeBytes: BigInt(fileBytes.length),
            mimeType: file.type,
            contentHash,
            chainHash,
            createdAt,
          },
        },
      },
      select: {
        id: true,
        type: true,
        version: true,
        name: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      document: {
        ...document,
        url: isTenantDocument ? null : document.url,
        downloadUrl: `/api/documents/${document.id}`,
        secureAccess,
        sizeBytes: document.sizeBytes === null ? null : Number(document.sizeBytes),
      },
    }, { status: 201 });
  } catch (error) {
    console.error('Upload document error:', error);
    return NextResponse.json(
      { error: 'Failed to upload document' },
      { status: 500 }
    );
  }
}
