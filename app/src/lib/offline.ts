// Public builds cannot contact the private service.
export const detectRuntime = async () => ({mode:'node',sessionToken:'',vaultReady:false});
export const forgetStoredCredentials = async () => false;
export async function sendAssistantMessage() { throw new Error('Offline demo'); }
