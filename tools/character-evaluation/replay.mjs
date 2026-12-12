export default class CapturedCharacterProvider {
  constructor(options) {
    this.providerId = options.id;
    this.outputs = options.config.outputs;
  }

  id() {
    return this.providerId;
  }

  async callApi(_prompt, { vars }) {
    const output = this.outputs[vars.caseId];
    return typeof output === 'string' ? { output } : { error: 'Case is missing from this capture.' };
  }
};
