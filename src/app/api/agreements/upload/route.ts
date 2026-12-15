import { randomUUID } from 'node:crypto';
import { convertUpload } from '@/lib/agreements/signing-pdf';
import { SigningError } from '@/lib/agreements/signing';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { extractAgreementDocument } from '@/lib/agreements/document-intelligence';
import { computeDocumentVersionChainHash, sha256Hex } from '@/lib/legal-hash';

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ['.pdf', '.doc', '.docx'];
const SUPPORTING_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

function hasAcceptedExtension(name: string, supporting: boolean) {
  return [...ACCEPTED_EXTENSIONS, ...(supporting ? SUPPORTING_EXTENSIONS : [])].some((extension) =>
    name.toLowerCase().endsWith(extension)
  );
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord', 'agent', 'estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const kind = formData.get('kind') === 'supporting' ? 'supporting' : 'agreement';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Choose an agreement document to upload.' },
        { status: 400 }
      );
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'The selected file is empty.' }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'Agreement files must be 20 MB or smaller.' },
        { status: 413 }
      );
    }
    const supporting = kind === 'supporting';
    if (
      !hasAcceptedExtension(file.name, supporting) &&
      !ACCEPTED_MIME_TYPES.includes(file.type) &&
      !(supporting && file.type.startsWith('image/'))
    ) {
      return NextResponse.json(
        { error: 'Upload a PDF, DOC, or DOCX file. Scanned documents should be uploaded as PDF.' },
        { status: 415 }
      );
    }

    const id = randomUUID();
    const original = supporting ? null : Buffer.from(await file.arrayBuffer());
    const converted = original ? await convertUpload(file, original) : null;
    const [uploaded, extraction] = await Promise.all([
      original
        ? { url: '/api/agreements/upload?documentId=' + id, publicId: id }
        : uploadToCloudinary(
            file,
            `propati/agreements/${user.id}/${kind}`,
            file.type === 'application/pdf' || !file.type.startsWith('image/') ? 'raw' : 'image'
          ),
      supporting
        ? null
        : extractAgreementDocument(
            new File([new Uint8Array(converted ?? original!)], file.name, {
              type: 'application/pdf',
            })
          ),
    ]);

    const storedBytes = converted ?? original;
    if (!storedBytes) throw new SigningError('The uploaded document has no readable bytes.', 422);
    const createdAt = new Date();
    const contentHash = sha256Hex(storedBytes);
    const chainHash = computeDocumentVersionChainHash(null, contentHash, createdAt);

    const document = await prisma.document.create({
      data: {
        id,
        ...(original ? { agreementUpload: { create: { original, converted } } } : {}),
        uploadedById: user.id,
        type: kind === 'supporting' ? 'other' : 'agreement',
        version: 1,
        currentVersion: 1,
        url: uploaded.url,
        name: file.name,
        mimeType: file.type || null,
        sizeBytes: BigInt(file.size),
        accessControl: 'private',
        createdAt,
        versions: {
          create: {
            version: 1,
            url: uploaded.url,
            sizeBytes: BigInt(storedBytes.length),
            mimeType: 'application/pdf',
            contentHash,
            chainHash,
            createdAt,
          },
        },
        chainHash,
      },
      select: {
        id: true,
        name: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
        version: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        document: {
          ...document,
          sizeBytes: document.sizeBytes ? Number(document.sizeBytes) : null,
          publicId: uploaded.publicId,
          classification: kind,
        },
        extraction,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SigningError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Agreement upload error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The agreement could not be uploaded. Try again.',
      },
      { status: 502 }
    );
  }
}

export async function GET(request: NextRequest) {
  const auth = await withAuth(request, ['landlord', 'agent', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const upload = await prisma.agreementUpload.findFirst({
    where: {
      documentId: request.nextUrl.searchParams.get('documentId') || '',
      document: { uploadedById: auth.user.id },
    },
  });
  if (!upload) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(upload.converted ?? upload.original), {
    headers: {
      'Content-Type': 'application/pdf',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
