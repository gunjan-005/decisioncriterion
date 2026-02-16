document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const btnGenerate = document.getElementById('btn-generate');
    const btnCalculate = document.getElementById('btn-calculate');
    const inputAlts = document.getElementById('num-alternatives');
    const inputStates = document.getElementById('num-states');
    const dataSection = document.getElementById('data-section');
    const matrixContainer = document.getElementById('matrix-container');
    const selectCriterion = document.getElementById('criterion');
    const hurwiczInputs = document.getElementById('hurwicz-inputs');
    const resultsSection = document.getElementById('results-section');
    const resultsContent = document.getElementById('results-content');
    
    // State
    let numAlts = 3;
    let numStates = 3;

    // Listeners
    btnGenerate.addEventListener('click', generateTable);
    
    selectCriterion.addEventListener('change', (e) => {
        if (e.target.value === 'hurwicz') {
            hurwiczInputs.classList.remove('hidden');
        } else {
            hurwiczInputs.classList.add('hidden');
        }
    });

    btnCalculate.addEventListener('click', calculateDecision);

    // Initial load
    generateTable();

    function generateTable() {
        numAlts = parseInt(inputAlts.value) || 2;
        numStates = parseInt(inputStates.value) || 2;

        if (numAlts < 2) numAlts = 2;
        if (numStates < 2) numStates = 2;

        let html = '<table><thead><tr><th>Alternative / State</th>';
        
        // Header Row (States)
        for (let j = 0; j < numStates; j++) {
            html += `<th>State ${j + 1}</th>`;
        }
        html += '</tr></thead><tbody>';

        // Probability Row
        html += '<tr class="prob-row"><td><strong>Probability</strong></td>';
        for (let j = 0; j < numStates; j++) {
            html += `<td><input type="number" step="0.01" min="0" max="1" class="prob-input" data-col="${j}" placeholder="0.00"></td>`;
        }
        html += '</tr>';

        // Data Rows (Alternatives)
        for (let i = 0; i < numAlts; i++) {
            html += `<tr><td><input type="text" class="alt-name" value="Alternative ${i + 1}"></td>`;
            for (let j = 0; j < numStates; j++) {
                html += `<td><input type="number" class="payoff-input" data-row="${i}" data-col="${j}" placeholder="0"></td>`;
            }
            html += '</tr>';
        }

        html += '</tbody></table>';
        matrixContainer.innerHTML = html;
        dataSection.classList.remove('hidden');
        resultsSection.classList.add('hidden');
    }

    function getMatrixData() {
        // Returns { alternatives: [], probabilities: [], matrix: [][] }
        const alts = [];
        const probs = [];
        const matrix = [];

        // Get Alternatives Names
        document.querySelectorAll('.alt-name').forEach(input => alts.push(input.value));

        // Get Probabilities
        document.querySelectorAll('.prob-input').forEach(input => {
             const val = parseFloat(input.value);
             probs.push(isNaN(val) ? 0 : val);
        });

        // Get Matrix
        const payoffInputs = document.querySelectorAll('.payoff-input');
        // Group by row
        for (let i = 0; i < numAlts; i++) {
            const row = [];
            for (let j = 0; j < numStates; j++) {
                // Find input specific to this position 
                // Note: The simple querySelectorAll approach returns in DOM order, which matches loop order usually, 
                // but relying on data attributes is safer if structure changes.
                // However, since we rebuilt the table, DOM order is consistent.
                const val = parseFloat(payoffInputs[i * numStates + j].value);
                row.push(isNaN(val) ? 0 : val);
            }
            matrix.push(row);
        }

        return { alts, probs, matrix };
    }

    function calculateDecision() {
        const { alts, probs, matrix } = getMatrixData();
        const criterion = selectCriterion.value;
        const alpha = parseFloat(document.getElementById('alpha').value) || 0.5;

        // Validation for Bayes
        if (criterion === 'bayes') {
            const sumProbs = probs.reduce((a, b) => a + b, 0);
            if (Math.abs(sumProbs - 1) > 0.001) {
                alert(`Probabilities must sum to 1. Current sum: ${sumProbs.toFixed(2)}`);
                // We proceed anyway but warn user? Or stop? Let's stop.
                // return; // Uncomment to strict enforce
            }
        }

        let results = [];
        let optimalIndex = -1;
        let optimalValue = -Infinity;
        let detailsHtml = '';

        if (criterion === 'maximax') {
            // Find max of each row, then max of those
            results = matrix.map(row => Math.max(...row));
            optimalValue = Math.max(...results);
            optimalIndex = results.indexOf(optimalValue); // First match
            detailsHtml = generateResultTable(alts, results, 'Row Max');
        } else if (criterion === 'maximin') {
            // Find min of each row, then max of those
            results = matrix.map(row => Math.min(...row));
            optimalValue = Math.max(...results);
            optimalIndex = results.indexOf(optimalValue);
            detailsHtml = generateResultTable(alts, results, 'Row Min');
        } else if (criterion === 'minimax-regret') {
            // 1. Find max of each column
            const colMaxs = [];
            for (let j = 0; j < numStates; j++) {
                let max = -Infinity;
                for (let i = 0; i < numAlts; i++) max = Math.max(max, matrix[i][j]);
                colMaxs.push(max);
            }

            // 2. Create Regret Matrix (ColMax - Value)
            const regretMatrix = matrix.map(row => 
                row.map((val, j) => colMaxs[j] - val)
            );

            // 3. Find max regret for each row
            results = regretMatrix.map(row => Math.max(...row));
            
            // 4. Find MIN of those max regrets
            optimalValue = Math.min(...results);
            optimalIndex = results.indexOf(optimalValue);

            detailsHtml = generateRegretTable(alts, regretMatrix, results);

        } else if (criterion === 'bayes') {
            // EMV = Sum(Payoff * Prob)
            results = matrix.map(row => 
                row.reduce((acc, val, j) => acc + (val * probs[j]), 0)
            );
            optimalValue = Math.max(...results);
            optimalIndex = results.indexOf(optimalValue);
            detailsHtml = generateResultTable(alts, results, 'EMV');

        } else if (criterion === 'hurwicz') {
            // (Max * Alpha) + (Min * (1-Alpha))
            results = matrix.map(row => {
                const max = Math.max(...row);
                const min = Math.min(...row);
                return (max * alpha) + (min * (1 - alpha));
            });
            optimalValue = Math.max(...results);
            optimalIndex = results.indexOf(optimalValue);
            detailsHtml = generateHurwiczTable(alts, matrix, results, alpha);
        }

        renderResults(alts[optimalIndex], optimalValue, detailsHtml, criterion);
    }

    function generateResultTable(alts, values, label) {
        let html = `<table><thead><tr><th>Alternative</th><th>${label}</th></tr></thead><tbody>`;
        const maxVal = Math.max(...values);
        
        // Use tolerance for float comparison
        const isOptimal = (val) => Math.abs(val - maxVal) < 0.000001;

        alts.forEach((alt, i) => {
            const val = values[i];
            const highlight = isOptimal(val) ? 'class="highlight-row"' : '';
            const valClass = isOptimal(val) ? 'best-value' : '';
            html += `<tr ${highlight}><td>${alt}</td><td class="${valClass}">${val.toFixed(2)}</td></tr>`;
        });
        html += '</tbody></table>';
        return html;
    }

    function generateRegretTable(alts, regretMatrix, maxRegrets) {
        let html = '<h4>Regret Matrix & Max Regret</h4><table><thead><tr><th>Alternative</th>';
        for(let j=0; j<numStates; j++) html += `<th>R${j+1}</th>`;
        html += '<th>Max Regret</th></tr></thead><tbody>';

        const minMaxRegret = Math.min(...maxRegrets);
        
        alts.forEach((alt, i) => {
            const maxReg = maxRegrets[i];
            const isOpt = Math.abs(maxReg - minMaxRegret) < 0.000001;
            const highlight = isOpt ? 'class="highlight-row"' : '';
            const valClass = isOpt ? 'best-value' : '';

            html += `<tr ${highlight}><td>${alt}</td>`;
            regretMatrix[i].forEach(r => html += `<td>${r.toFixed(2)}</td>`);
            html += `<td class="${valClass}">${maxReg.toFixed(2)}</td></tr>`;
        });
        html += '</tbody></table>';
        return html;
    }

    function generateHurwiczTable(alts, matrix, results, alpha) {
        let html = `<h4>Hurwicz (α=${alpha})</h4><table><thead><tr><th>Alternative</th><th>Max</th><th>Min</th><th>Value</th></tr></thead><tbody>`;
        const maxVal = Math.max(...results);

        alts.forEach((alt, i) => {
            const rowMax = Math.max(...matrix[i]);
            const rowMin = Math.min(...matrix[i]);
            const val = results[i];
            
            const isOpt = Math.abs(val - maxVal) < 0.000001;
            const highlight = isOpt ? 'class="highlight-row"' : '';
            const valClass = isOpt ? 'best-value' : '';

            html += `<tr ${highlight}><td>${alt}</td><td>${rowMax}</td><td>${rowMin}</td><td class="${valClass}">${val.toFixed(2)}</td></tr>`;
        });
        html += '</tbody></table>';
        return html;
    }

    function renderResults(bestAlt, bestVal, tableHtml, criterion) {
        const criterionLabels = {
            'maximax': 'Maximax',
            'maximin': 'Maximin',
            'minimax-regret': 'Minimax Regret',
            'bayes': 'Bayes (EMV)',
            'hurwicz': 'Hurwicz'
        };

        const resultLabel = criterionLabels[criterion] || criterion;
        const valueLabel = criterion === 'minimax-regret' ? 'Minimum Max Regret' : 'Maximum Value';
        
        let html = `
            <div class="result-summary">
                <h3>Optimal Decision: ${bestAlt}</h3>
                <p>Criterion: <strong>${resultLabel}</strong></p>
                <p>${valueLabel}: <strong>${bestVal.toFixed(2)}</strong></p>
            </div>
            <div class="details-table">
                ${tableHtml}
            </div>
        `;
        
        resultsContent.innerHTML = html;
        resultsSection.classList.remove('hidden');
        resultsSection.scrollIntoView({ behavior: 'smooth' });
    }
});
