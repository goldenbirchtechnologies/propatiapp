import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { extractAgreementDocument } from '@/lib/agreements/document-intelligence';

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ['.pdf', '.doc', '.docx'];
const SUPPORTING_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

function hasAcceptedExtension(name: string, supporting: boolean) {
  return [...ACCEPTED_EXTENSIONS, ...(supporting ? SUPPORTING_EXTENSIONS : [])].some(
    (extension) => name.toLowerCase().endsWith(extension)
  );
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['agent', 'estate_manager', 'admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const kind = formData.get('kind') === 'supporting' ? 'supporting' : 'agreement';

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Choose an agreement document to upload.' }, { status: 400 });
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

    const [uploaded, extraction] = await Promise.all([
      uploadToCloudinary(
        file,
        `propati/agreements/${user.id}/${kind}`,
        file.type === 'application/pdf' || !file.type.startsWith('image/') ? 'raw' : 'image'
      ),
      extractAgreementDocument(file),
    ]);

    const document = await prisma.document.create({
      data: {
        uploadedById: user.id,
        type: kind === 'supporting' ? 'other' : 'agreement',
        version: 1,
        currentVersion: 1,
        url: uploaded.url,
        name: file.name,
        mimeType: file.type || null,
        sizeBytes: BigInt(file.size),
        accessControl: 'private',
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
