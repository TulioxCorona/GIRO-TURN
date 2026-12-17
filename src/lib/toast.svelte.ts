class Toast {
  text = $state('');
  private t: ReturnType<typeof setTimeout> | undefined;
  say(text: string) {
    this.text = text;
    clearTimeout(this.t);
    this.t = setTimeout(() => (this.text = ''), 2400);
  }
}
export const toast = new Toast();
