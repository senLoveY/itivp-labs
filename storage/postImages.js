const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
const {
    S3Client, HeadBucketCommand, CreateBucketCommand, PutObjectCommand,
    GetObjectCommand, DeleteObjectCommand
} = require('@aws-sdk/client-s3');

const postBucket = process.env.S3_IMAGE_BUCKET || 'post-images';
const avatarBucket = process.env.S3_AVATAR_BUCKET || 'avatars';
const chatBucket = process.env.S3_CHAT_IMAGE_BUCKET || 'chat-images';
const client = process.env.S3_ENDPOINT && new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY,
        secretAccessKey: process.env.S3_SECRET_KEY
    }
});

const readyBuckets = new Map();
function bucketFor(image) {
    if (image.kind === 'avatar') return avatarBucket;
    if (image.kind === 'chat') return chatBucket;
    return postBucket;
}

async function prepareImage(buffer, { avatar = false } = {}) {
    const input = sharp(buffer, { animated: true, limitInputPixels: 25_000_000, failOn: 'warning' });
    const meta = await input.metadata();
    if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes(meta.format) ||
        (meta.format === 'heif' && meta.compression !== 'av1') ||
        meta.width * meta.height > 25_000_000 ||
        ((meta.pages || 1) > 1 && meta.format !== 'gif')) {
        throw new Error('Unsupported image');
    }

    const resized = avatar
        ? sharp(buffer, { limitInputPixels: 25_000_000, failOn: 'warning' }).autoOrient().resize(256, 256, { fit: 'cover' })
        : input.autoOrient().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
    const gif = !avatar && meta.format === 'gif';
    const { data, info } = await (gif ? resized.gif() : resized.webp({ quality: 85 }))
        .toBuffer({ resolveWithObject: true });
    if (data.length > 10 * 1024 * 1024) throw new Error('Encoded image too large');

    return {
        data,
        image: {
            key: randomUUID(),
            ...(avatar ? { kind: 'avatar' } : {}),
            type: gif ? 'image/gif' : 'image/webp',
            width: info.width,
            height: info.pageHeight || info.height
        }
    };
}

function ensureImageBucket(image) {
    if (!client) throw new Error('S3 storage is not configured');
    const bucket = bucketFor(image);
    if (!readyBuckets.has(bucket)) {
        const pending = client.send(new HeadBucketCommand({ Bucket: bucket })).catch(async error => {
            if (error.$metadata?.httpStatusCode !== 404) throw error;
            try {
                await client.send(new CreateBucketCommand({ Bucket: bucket }));
            } catch (createError) {
                if (createError.name !== 'BucketAlreadyOwnedByYou') throw createError;
            }
        }).catch(error => {
            readyBuckets.delete(bucket);
            throw error;
        });
        readyBuckets.set(bucket, pending);
    }
    return readyBuckets.get(bucket);
}

async function saveImage({ data, image }) {
    await ensureImageBucket(image);
    await client.send(new PutObjectCommand({
        Bucket: bucketFor(image), Key: image.key, Body: data, ContentType: image.type
    }));
}

function readImage(image) {
    if (!client) throw new Error('S3 storage is not configured');
    return client.send(new GetObjectCommand({ Bucket: bucketFor(image), Key: image.key }));
}

async function removeImage(image) {
    if (!image || !client) return false;
    try {
        await client.send(new DeleteObjectCommand({ Bucket: bucketFor(image), Key: image.key }));
        return true;
    } catch (error) {
        console.error('Could not remove stored image:', error.name);
        return false;
    }
}

module.exports = { prepareImage, saveImage, readImage, removeImage };
