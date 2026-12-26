export class ProviderHttpError extends Error {
    status;
    providerCode;
    constructor(status, providerCode, message) {
        super(message);
        this.name = 'ProviderHttpError';
        this.status = status;
        this.providerCode = providerCode;
    }
}
