/* TEMPORARY probe, not part of the product: answers whether a URL-served module worker starts at
   all under cross-origin isolation on this origin. Delete when answered. */
self.postMessage({kind:'diag', text:'probe-worker started'});
self.onmessage = () => self.postMessage({kind:'diag', text:'probe-worker got a message'});
