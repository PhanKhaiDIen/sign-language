const jwt = require('jsonwebtoken');

const PLACEHOLDER_JWT_SECRET = 'doi-thanh-chuoi-ngau-nhien-dai';
const MIN_JWT_SECRET_LENGTH = 32;
const JWT_ALGORITHM = 'HS256';
const DEFAULT_EXPIRES_IN = '7d';

function validateJwtSecret(raw = process.env.JWT_SECRET, options = {}) {
    const {
        nodeEnv = process.env.NODE_ENV,
        allowDevJwt = process.env.ALLOW_DEV_JWT === 'true',
    } = options;
    const secret = typeof raw === 'string' ? raw.trim() : '';

    if (!secret) {
        throw new Error('[auth] JWT_SECRET is required');
    }
    if (secret === PLACEHOLDER_JWT_SECRET) {
        throw new Error('[auth] JWT_SECRET must not use the example placeholder value');
    }
    if (secret.length < MIN_JWT_SECRET_LENGTH) {
        if (nodeEnv === 'test') {
            return { secret, weakDevAllowed: false };
        }
        if (allowDevJwt && nodeEnv !== 'production') {
            return { secret, weakDevAllowed: true };
        }
        throw new Error(`[auth] JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`);
    }
    return { secret, weakDevAllowed: false };
}

function getJwtSecret() {
    return validateJwtSecret().secret;
}

function signToken(payload, options = {}) {
    return jwt.sign(payload, getJwtSecret(), {
        expiresIn: DEFAULT_EXPIRES_IN,
        ...options,
        algorithm: JWT_ALGORITHM,
    });
}

function verifyJwt(token) {
    return jwt.verify(token, getJwtSecret(), {
        algorithms: [JWT_ALGORITHM],
    });
}

module.exports = {
    PLACEHOLDER_JWT_SECRET,
    MIN_JWT_SECRET_LENGTH,
    JWT_ALGORITHM,
    validateJwtSecret,
    getJwtSecret,
    signToken,
    verifyJwt,
};
