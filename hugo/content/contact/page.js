function onSubmitForm(token) {
    document.getElementById('contactForm').dataset.turnstileToken = token;
    const submitButton = document.getElementById('submitButton');
    if (submitButton && !submitButton.classList.contains('loading')) {
        submitButton.disabled = false;
    }
}

function onTurnstileExpired() {
    const form = document.getElementById('contactForm');
    delete form.dataset.turnstileToken;
    document.getElementById('submitButton').disabled = true;
}

document.addEventListener('DOMContentLoaded', function () {
    const contactForm = document.getElementById('contactForm');
    const submitButton = document.getElementById('submitButton');
    const formStatus = document.getElementById('formStatus');

    function showStatus(message, type) {
        formStatus.textContent = message;
        formStatus.className = 'form-status ' + type;
    }

    function setLoading(isLoading) {
        submitButton.classList.toggle('loading', isLoading);
        submitButton.disabled = isLoading;
    }

    contactForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const turnstileToken = this.dataset.turnstileToken;
        if (!turnstileToken) {
            showStatus('Please complete the CAPTCHA challenge.', 'error');
            return;
        }

        setLoading(true);
        formStatus.className = 'form-status';

        const formData = new FormData(this);
        const data = {};
        formData.forEach((value, key) => { data[key] = value; });
        data.cf_turnstile_response = turnstileToken;

        try {
            const response = await fetch(contactForm.dataset.endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (response.ok && result.success) {
                showStatus(result.acknowledgementSent === false
                    ? 'Your message was sent, but we could not send a confirmation email.'
                    : 'Message sent successfully! We will get back to you soon.', 'success');
                contactForm.reset();
            } else {
                showStatus('Failed to send message. Please try again or email us directly.', 'error');
            }
        } catch (error) {
            showStatus('An error occurred. Please try again later.', 'error');
        } finally {
            setLoading(false);
            onTurnstileExpired();
            if (typeof turnstile !== 'undefined') turnstile.reset();
        }
    });
});
